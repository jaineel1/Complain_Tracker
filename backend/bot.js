const TelegramBot = require('node-telegram-bot-api');
const { PrismaClient } = require('@prisma/client');
const axios = require('axios');

const token = process.env.TELEGRAM_BOT_TOKEN;
const ML_ENGINE_URL = process.env.ML_ENGINE_URL || 'http://localhost:8000';
const prisma = new PrismaClient();

let bot;

if (token) {
    bot = new TelegramBot(token, { polling: true });
    console.log("Telegram bot initialized.");

    bot.onText(/\/start/, (msg) => {
        bot.sendMessage(msg.chat.id, "Welcome to ComplainTracker AI. Type /complain <your issue> to lodge a complaint.");
    });

    bot.onText(/\/complain (.+)/, async (msg, match) => {
        const chatId = msg.chat.id;
        const text = match[1];

        bot.sendMessage(chatId, "Processing your complaint using our AI Multi-Agent system...");

        try {
            // Call ML Engine directly here since they share same ENV
            const mlResponse = await axios.post(`${ML_ENGINE_URL}/analyze`, { text });
            const { category, priority, sentiment, recommendation, validation_flag } = mlResponse.data;

            // Optional: explain the AI behavior
            let aiContext = `🤖 AI Analysis Complete:\n- Category: ${category}\n- Priority: ${priority}\n- Recommended Action: ${recommendation}`;

            // Save to DB
            const complaint = await prisma.complaint.create({
                data: {
                    text,
                    category,
                    priority,
                    recommendation,
                    sentiment,
                    validation_flag
                }
            });

            bot.sendMessage(chatId, `Complaint logged successfully! ID: ${complaint.id}\n\n${aiContext}`);
        } catch (error) {
            console.error("Bot Error:", error.message);
            bot.sendMessage(chatId, "Sorry, there was an error processing your complaint.");
        }
    });

    bot.onText(/\/status (.+)/, async (msg, match) => {
        const chatId = msg.chat.id;
        const id = match[1];

        try {
            const complaint = await prisma.complaint.findUnique({ where: { id } });
            if (complaint) {
                bot.sendMessage(chatId, `Status for Complaint ${id}: ${complaint.status}\nAI Recommendation: ${complaint.recommendation}`);
            } else {
                bot.sendMessage(chatId, "Complaint not found.");
            }
        } catch (error) {
            bot.sendMessage(chatId, "Error fetching status.");
        }
    });
} else {
    console.log("No TELEGRAM_BOT_TOKEN provided, skipping telegram integration.");
}

module.exports = bot;
