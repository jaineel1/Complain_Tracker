require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { PrismaClient } = require('@prisma/client');
const axios = require('axios');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { authenticateToken, requireRole, JWT_SECRET } = require('./authMiddleware');
require('./bot'); // Initialize Telegram Bot

const prisma = new PrismaClient();
const app = express();
app.use(cors());
app.use(express.json({ limit: '8mb' }));

const ML_ENGINE_URL = process.env.ML_ENGINE_URL || 'http://localhost:8001';

// SLA hours by priority
const SLA_HOURS = { High: 24, Medium: 48, Low: 72 };
const slaDeadline = (createdAt, priority) => {
    const h = SLA_HOURS[priority] || 72;
    return new Date(new Date(createdAt).getTime() + h * 3600 * 1000);
};

const pushNotification = async ({ userId, complaintId, title, message, type = 'UPDATE' }) => {
    if (!userId) return null;
    try {
        return await prisma.notification.create({
            data: { userId, complaintId, title, message, type }
        });
    } catch (e) {
        console.error('Notification create failed:', e.message);
        return null;
    }
};

// ======================= AUTH ROUTES =======================

app.post('/api/auth/register', async (req, res) => {
    try {
        const { username, password } = req.body;
        if (!username || !password) return res.status(400).json({ error: 'Username and password required' });

        const existing = await prisma.user.findUnique({ where: { username } });
        if (existing) return res.status(400).json({ error: 'Username taken' });

        const hashedPassword = await bcrypt.hash(password, 10);
        await prisma.user.create({
            data: { username, password: hashedPassword, role: 'CUSTOMER' }
        });
        res.json({ success: true, message: 'Customer registered successfully' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

app.post('/api/auth/login', async (req, res) => {
    try {
        const { username, password } = req.body;
        const user = await prisma.user.findUnique({ where: { username } });
        if (!user) return res.status(400).json({ error: 'Invalid credentials' });

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) return res.status(400).json({ error: 'Invalid credentials' });

        const token = jwt.sign({ id: user.id, username: user.username, role: user.role }, JWT_SECRET, { expiresIn: '10h' });
        res.json({ token, user: { id: user.id, username: user.username, role: user.role } });
    } catch (err) {
        res.status(500).json({ error: 'Server error' });
    }
});

app.put('/api/auth/password', authenticateToken, async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;
        if (!currentPassword || !newPassword) return res.status(400).json({ error: 'Both current and new password are required' });
        if (newPassword.length < 4) return res.status(400).json({ error: 'Password must be at least 4 characters' });

        const user = await prisma.user.findUnique({ where: { id: req.user.id } });
        if (!user) return res.status(404).json({ error: 'User not found' });

        const isMatch = await bcrypt.compare(currentPassword, user.password);
        if (!isMatch) return res.status(400).json({ error: 'Current password is incorrect' });

        const hashed = await bcrypt.hash(newPassword, 10);
        await prisma.user.update({ where: { id: req.user.id }, data: { password: hashed } });
        res.json({ success: true, message: 'Password updated' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

// ======================= ADMIN USER ROUTES =======================

// Role management scope:
//   ADMIN:   can create/edit/delete any role
//   MANAGER: can create/edit/delete only CUSTOMER, CSE, QA (no MANAGER/ADMIN)
const ALL_ROLES = ['CSE', 'QA', 'MANAGER', 'ADMIN', 'CUSTOMER'];
const MANAGER_MANAGEABLE = ['CSE', 'QA', 'CUSTOMER'];
const rolesActorCanAssign = (actorRole) => actorRole === 'ADMIN' ? ALL_ROLES : MANAGER_MANAGEABLE;

app.get('/api/admin/users', authenticateToken, requireRole(['ADMIN', 'MANAGER']), async (req, res) => {
    try {
        const users = await prisma.user.findMany({
            select: { id: true, username: true, role: true, createdAt: true },
            orderBy: { createdAt: 'desc' }
        });
        res.json(users);
    } catch (err) {
        res.status(500).json({ error: 'Server error' });
    }
});

app.post('/api/admin/users', authenticateToken, requireRole(['ADMIN', 'MANAGER']), async (req, res) => {
    try {
        const { username, password, role } = req.body;
        if (!username || !password) return res.status(400).json({ error: 'Username and password required' });

        const allowed = rolesActorCanAssign(req.user.role);
        if (!allowed.includes(role)) {
            return res.status(403).json({ error: `You cannot create a user with role ${role}. Allowed: ${allowed.join(', ')}` });
        }

        const existing = await prisma.user.findUnique({ where: { username } });
        if (existing) return res.status(400).json({ error: 'Username already taken' });

        const hashedPassword = await bcrypt.hash(password, 10);
        const user = await prisma.user.create({
            data: { username, password: hashedPassword, role }
        });

        // Welcome notification for the newly created account
        await pushNotification({
            userId: user.id,
            complaintId: null,
            title: 'Welcome to ComplainTracker',
            message: `Your ${role} account has been created by ${req.user.username}. Please sign in with your temporary password and update it from Settings.`,
            type: 'SYSTEM'
        });

        res.json({ success: true, user: { id: user.id, username: user.username, role: user.role } });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

app.put('/api/admin/users/:id', authenticateToken, requireRole(['ADMIN', 'MANAGER']), async (req, res) => {
    try {
        const { id } = req.params;
        const { role, password } = req.body;
        if (id === req.user.id) return res.status(400).json({ error: 'Cannot modify your own account here' });

        const target = await prisma.user.findUnique({ where: { id } });
        if (!target) return res.status(404).json({ error: 'User not found' });

        const allowed = rolesActorCanAssign(req.user.role);
        // Manager cannot touch ADMIN or other MANAGER accounts
        if (req.user.role === 'MANAGER' && !MANAGER_MANAGEABLE.includes(target.role)) {
            return res.status(403).json({ error: `Managers cannot modify ${target.role} accounts.` });
        }

        const data = {};
        if (role !== undefined) {
            if (!allowed.includes(role)) return res.status(403).json({ error: `Role ${role} outside your scope` });
            data.role = role;
        }
        if (password) {
            if (password.length < 4) return res.status(400).json({ error: 'Password must be at least 4 characters' });
            data.password = await bcrypt.hash(password, 10);
        }

        const user = await prisma.user.update({
            where: { id }, data, select: { id: true, username: true, role: true }
        });
        res.json({ success: true, user });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

app.delete('/api/admin/users/:id', authenticateToken, requireRole(['ADMIN', 'MANAGER']), async (req, res) => {
    try {
        const { id } = req.params;
        if (id === req.user.id) return res.status(400).json({ error: 'Cannot delete your own account' });

        const target = await prisma.user.findUnique({ where: { id } });
        if (!target) return res.status(404).json({ error: 'User not found' });

        if (req.user.role === 'MANAGER' && !MANAGER_MANAGEABLE.includes(target.role)) {
            return res.status(403).json({ error: `Managers cannot delete ${target.role} accounts.` });
        }

        await prisma.complaint.updateMany({ where: { userId: id }, data: { userId: null } });
        await prisma.user.delete({ where: { id } });
        res.json({ success: true });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

// ======================= COMPLAINT ROUTES =======================

const generateTicketId = () => `CMP-${Math.floor(1000 + Math.random() * 9000)}`;

app.post('/api/complaints', authenticateToken, async (req, res) => {
    try {
        const { text, mobileNumber, imageUrl } = req.body;
        if (!text) return res.status(400).json({ error: 'Complaint text is required' });

        if (req.user.role === 'CUSTOMER' && !mobileNumber) {
            return res.status(400).json({ error: 'Mobile number is compulsory for submission' });
        }

        const mlResponse = await axios.post(`${ML_ENGINE_URL}/analyze`, { text });
        const { category, priority, sentiment, recommendation, validation_flag, explanation } = mlResponse.data;

        const ticketId = generateTicketId();

        const complaint = await prisma.complaint.create({
            data: {
                ticketId,
                text,
                category,
                priority,
                recommendation,
                sentiment,
                validation_flag,
                explanation,
                mobileNumber,
                imageUrl,
                userId: req.user.id
            }
        });

        await pushNotification({
            userId: req.user.id,
            complaintId: complaint.id,
            title: `Complaint ${complaint.ticketId} received`,
            message: `Your complaint has been registered. AI tagged it as ${category} with ${priority} priority. Recommendation: ${recommendation}`,
            type: 'UPDATE'
        });

        res.json({ success: true, complaint });
    } catch (error) {
        console.error("Error processing complaint:", error.message);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

app.get('/api/complaints', authenticateToken, requireRole(['CSE', 'QA', 'MANAGER', 'ADMIN']), async (req, res) => {
    try {
        const { status, priority, category, search } = req.query;
        const where = {};
        if (status) where.status = status;
        if (priority) where.priority = priority;
        if (category) where.category = category;
        if (search) where.text = { contains: search };

        const complaints = await prisma.complaint.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            include: { User: { select: { username: true, id: true } } }
        });
        res.json(complaints);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

app.get('/api/complaints/me', authenticateToken, requireRole(['CUSTOMER']), async (req, res) => {
    try {
        const complaints = await prisma.complaint.findMany({
            where: { userId: req.user.id },
            orderBy: { createdAt: 'desc' }
        });
        res.json(complaints);
    } catch (error) {
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

app.get('/api/complaints/:id', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const complaint = await prisma.complaint.findUnique({
            where: { id },
            include: {
                User: { select: { username: true, id: true } },
                notes: {
                    orderBy: { createdAt: 'desc' },
                    include: { author: { select: { username: true, role: true } } }
                }
            }
        });

        if (!complaint) return res.status(404).json({ error: 'Complaint not found' });

        if (req.user.role === 'CUSTOMER' && complaint.userId !== req.user.id) {
            return res.status(403).json({ error: 'Unauthorized access to this complaint' });
        }

        res.json(complaint);
    } catch (err) {
        res.status(500).json({ error: 'Server error' });
    }
});

app.put('/api/complaints/:id', authenticateToken, requireRole(['CSE', 'QA', 'MANAGER', 'ADMIN']), async (req, res) => {
    try {
        const { id } = req.params;
        const { status, priority, category, resolutionTime } = req.body;

        const current = await prisma.complaint.findUnique({ where: { id } });
        if (!current) return res.status(404).json({ error: 'Complaint not found' });

        // CSE can only set OPEN/IN_PROGRESS/RESOLVED; superior roles can ESCALATE + change priority/category
        const superior = ['MANAGER', 'ADMIN'].includes(req.user.role);
        const updateData = {};
        if (status !== undefined) updateData.status = status;
        if (resolutionTime !== undefined) updateData.resolutionTime = resolutionTime;
        if (superior || req.user.role === 'QA') {
            if (priority !== undefined) updateData.priority = priority;
            if (category !== undefined) updateData.category = category;
        }

        if (updateData.status === 'RESOLVED' && !updateData.resolutionTime) {
            const diffMs = Date.now() - new Date(current.createdAt).getTime();
            updateData.resolutionTime = Math.max(1, Math.round(diffMs / 3600000));
        }

        const updated = await prisma.complaint.update({ where: { id }, data: updateData });

        // Notify owner
        if (current.userId) {
            const changes = [];
            if (status && status !== current.status) changes.push(`status → ${status}`);
            if (priority && priority !== current.priority) changes.push(`priority → ${priority}`);
            if (category && category !== current.category) changes.push(`category → ${category}`);
            if (changes.length > 0) {
                const type = status === 'RESOLVED' ? 'RESOLUTION' : status === 'ESCALATED' ? 'ESCALATION' : 'STATUS_CHANGE';
                await pushNotification({
                    userId: current.userId,
                    complaintId: id,
                    title: `Update on ${current.ticketId}`,
                    message: `Your complaint was updated by ${req.user.username} (${req.user.role}): ${changes.join(', ')}.`,
                    type
                });
            }
        }

        res.json(updated);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

app.put('/api/complaints/:id/images', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const { imageUrl } = req.body; // Expecting JSON string of array
        if (!imageUrl) return res.status(400).json({ error: 'Image data required' });

        const complaint = await prisma.complaint.findUnique({ where: { id } });
        if (!complaint) return res.status(404).json({ error: 'Complaint not found' });

        // Authorization: Staff or Owner
        const isStaff = ['CSE', 'QA', 'MANAGER', 'ADMIN'].includes(req.user.role);
        const isOwner = complaint.userId === req.user.id;
        if (!isStaff && !isOwner) return res.status(403).json({ error: 'Unauthorized' });

        // Merge images
        let existing = [];
        if (complaint.imageUrl) {
            try {
                const parsed = JSON.parse(complaint.imageUrl);
                existing = Array.isArray(parsed) ? parsed : [complaint.imageUrl];
            } catch (e) {
                existing = [complaint.imageUrl];
            }
        }

        let incoming = [];
        try {
            const parsed = JSON.parse(imageUrl);
            incoming = Array.isArray(parsed) ? parsed : [imageUrl];
        } catch (e) {
            incoming = [imageUrl];
        }

        const merged = [...existing, ...incoming];
        const updated = await prisma.complaint.update({
            where: { id },
            data: { imageUrl: JSON.stringify(merged) }
        });

        res.json(updated);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

app.delete('/api/complaints/:id/images/:index', authenticateToken, async (req, res) => {
    try {
        const { id, index } = req.params;
        const idx = parseInt(index);

        const complaint = await prisma.complaint.findUnique({ where: { id } });
        if (!complaint) return res.status(404).json({ error: 'Complaint not found' });

        // Authorization: Staff or Owner
        const isStaff = ['CSE', 'QA', 'MANAGER', 'ADMIN'].includes(req.user.role);
        const isOwner = complaint.userId === req.user.id;
        if (!isStaff && !isOwner) return res.status(403).json({ error: 'Unauthorized' });

        if (!complaint.imageUrl) return res.status(400).json({ error: 'No images to delete' });

        let images = [];
        try {
            const parsed = JSON.parse(complaint.imageUrl);
            images = Array.isArray(parsed) ? parsed : [complaint.imageUrl];
        } catch (e) {
            images = [complaint.imageUrl];
        }

        if (idx < 0 || idx >= images.length) return res.status(400).json({ error: 'Invalid image index' });

        images.splice(idx, 1);
        
        const updated = await prisma.complaint.update({
            where: { id },
            data: { imageUrl: images.length > 0 ? JSON.stringify(images) : null }
        });

        res.json(updated);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

app.delete('/api/complaints/:id', authenticateToken, requireRole(['MANAGER', 'ADMIN']), async (req, res) => {
    try {
        const { id } = req.params;
        const current = await prisma.complaint.findUnique({ where: { id } });
        if (!current) return res.status(404).json({ error: 'Complaint not found' });

        if (current.userId) {
            await pushNotification({
                userId: current.userId,
                complaintId: null,
                title: `Complaint ${current.ticketId} closed`,
                message: `Your complaint has been removed from the active queue by ${req.user.username}. If you believe this is an error, please reopen a new complaint.`,
                type: 'SYSTEM'
            });
        }

        await prisma.complaint.delete({ where: { id } });
        res.json({ success: true });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

// ======================= NOTES =======================

app.get('/api/complaints/:id/notes', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const notes = await prisma.note.findMany({
            where: { complaintId: id },
            orderBy: { createdAt: 'desc' },
            include: { author: { select: { username: true, role: true } } }
        });
        res.json(notes);
    } catch (err) {
        res.status(500).json({ error: 'Server error' });
    }
});

app.post('/api/complaints/:id/notes', authenticateToken, requireRole(['CSE', 'QA', 'MANAGER', 'ADMIN']), async (req, res) => {
    try {
        const { id } = req.params;
        const { text } = req.body;
        if (!text || !text.trim()) return res.status(400).json({ error: 'Note text required' });

        const complaint = await prisma.complaint.findUnique({ where: { id } });
        if (!complaint) return res.status(404).json({ error: 'Complaint not found' });

        const note = await prisma.note.create({
            data: { text: text.trim(), complaintId: id, authorId: req.user.id },
            include: { author: { select: { username: true, role: true } } }
        });
        res.json(note);
    } catch (err) {
        res.status(500).json({ error: 'Server error' });
    }
});

// ======================= NOTIFICATIONS =======================

app.get('/api/notifications', authenticateToken, async (req, res) => {
    try {
        const notifications = await prisma.notification.findMany({
            where: { userId: req.user.id },
            orderBy: { createdAt: 'desc' },
            include: { complaint: { select: { ticketId: true, status: true, category: true, priority: true } } }
        });
        res.json(notifications);
    } catch (err) {
        res.status(500).json({ error: 'Server error' });
    }
});

app.get('/api/notifications/unread-count', authenticateToken, async (req, res) => {
    try {
        const count = await prisma.notification.count({
            where: { userId: req.user.id, read: false }
        });
        res.json({ count });
    } catch (err) {
        res.status(500).json({ error: 'Server error' });
    }
});

app.put('/api/notifications/:id/read', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const notif = await prisma.notification.findUnique({ where: { id } });
        if (!notif || notif.userId !== req.user.id) return res.status(404).json({ error: 'Notification not found' });
        const updated = await prisma.notification.update({ where: { id }, data: { read: true } });
        res.json(updated);
    } catch (err) {
        res.status(500).json({ error: 'Server error' });
    }
});

app.put('/api/notifications/read-all', authenticateToken, async (req, res) => {
    try {
        await prisma.notification.updateMany({
            where: { userId: req.user.id, read: false },
            data: { read: true }
        });
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: 'Server error' });
    }
});

app.delete('/api/notifications/:id', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const notif = await prisma.notification.findUnique({ where: { id } });
        if (!notif || notif.userId !== req.user.id) return res.status(404).json({ error: 'Notification not found' });
        await prisma.notification.delete({ where: { id } });
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: 'Server error' });
    }
});

// ======================= ANALYTICS =======================

app.get('/api/analytics', authenticateToken, async (req, res) => {
    try {
        if (req.user.role === 'CUSTOMER') {
            const userId = req.user.id;
            const total = await prisma.complaint.count({ where: { userId } });
            const resolved = await prisma.complaint.count({ where: { userId, status: 'RESOLVED' } });
            const pending = total - resolved;
            const highPriority = await prisma.complaint.count({ where: { userId, priority: 'High', status: { not: 'RESOLVED' } } });

            const mine = await prisma.complaint.findMany({ where: { userId } });
            const categories = {};
            mine.forEach(c => { categories[c.category] = (categories[c.category] || 0) + 1; });

            return res.json({ total, resolved, pending, highPriority, categories, isPersonal: true });
        }

        if (!['CSE', 'QA', 'MANAGER', 'ADMIN'].includes(req.user.role)) {
            return res.status(403).json({ error: 'Unauthorized' });
        }

        const total = await prisma.complaint.count();
        const resolved = await prisma.complaint.count({ where: { status: 'RESOLVED' } });

        const allComplaints = await prisma.complaint.findMany();
        const now = Date.now();
        const slaViolations = allComplaints.filter(c => {
            if (c.status === 'RESOLVED') return c.resolutionTime && c.resolutionTime > (SLA_HOURS[c.priority] || 72);
            return now > slaDeadline(c.createdAt, c.priority).getTime();
        }).length;

        const categories = {};
        const priorities = { High: 0, Medium: 0, Low: 0 };
        allComplaints.forEach(c => {
            categories[c.category] = (categories[c.category] || 0) + 1;
            if (priorities[c.priority] !== undefined) priorities[c.priority]++;
        });

        // 7-day volume trend
        const trend = [];
        for (let i = 6; i >= 0; i--) {
            const day = new Date();
            day.setHours(0, 0, 0, 0);
            day.setDate(day.getDate() - i);
            const next = new Date(day);
            next.setDate(next.getDate() + 1);
            const count = allComplaints.filter(c => new Date(c.createdAt) >= day && new Date(c.createdAt) < next).length;
            trend.push({ name: day.toLocaleDateString('en-US', { weekday: 'short' }), count });
        }

        // Average resolution hours
        const resolvedList = allComplaints.filter(c => c.resolutionTime);
        const avgResolutionHours = resolvedList.length
            ? Math.round(resolvedList.reduce((a, b) => a + b.resolutionTime, 0) / resolvedList.length)
            : 0;

        res.json({
            total,
            resolved,
            pending: total - resolved,
            slaViolations,
            categories,
            priorities,
            trend,
            avgResolutionHours
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// SLA details per complaint
app.get('/api/sla', authenticateToken, requireRole(['CSE', 'QA', 'MANAGER', 'ADMIN']), async (req, res) => {
    try {
        const complaints = await prisma.complaint.findMany({
            orderBy: { createdAt: 'desc' },
            include: { User: { select: { username: true } } }
        });
        const now = Date.now();
        const enriched = complaints.map(c => {
            const createdMs = new Date(c.createdAt).getTime();
            const elapsedH = (now - createdMs) / 3600000;
            const limitH = SLA_HOURS[c.priority] || 72;
            const violated = c.status === 'RESOLVED'
                ? (c.resolutionTime || 0) > limitH
                : elapsedH > limitH;
            return {
                ...c,
                elapsedHours: Math.round(elapsedH * 10) / 10,
                limitHours: limitH,
                deadline: slaDeadline(c.createdAt, c.priority),
                violated
            };
        });
        res.json(enriched);
    } catch (err) {
        res.status(500).json({ error: 'Server error' });
    }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`Backend running on port ${PORT}`);
});
