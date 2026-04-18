#!/bin/bash

# ComplainTracker AI - Linux Launcher

echo "============================================"
echo "   ComplainTracker AI - Starting All Services"
echo "============================================"

# ---- 1. Prepare Backend ----
echo "[1/4] Preparing Backend..."
cd backend
if [ ! -d "node_modules" ]; then
    echo "Installing backend dependencies..."
    npm install
fi

# Generate Prisma client and push schema
echo "Initializing database..."
npx prisma generate
npx prisma db push
node seed.js

# Start Backend in background
echo "Starting Backend (Port 5000)..."
node server.js &
BACKEND_PID=$!
cd ..

# ---- 2. Prepare ML Engine ----
echo "[2/4] Preparing ML Engine..."
cd ml_engine
# Check for virtual environment
if [ ! -d "venv" ]; then
    echo "Creating virtual environment for ML Engine..."
    python3 -m venv venv
fi
source venv/bin/activate
echo "Installing ML dependencies..."
pip install fastapi uvicorn joblib pandas vaderSentiment scikit-learn

# Start ML Engine in background
echo "Starting ML Engine (Port 8001)..."
uvicorn main:app --host 0.0.0.0 --port 8001 --reload &
ML_PID=$!
deactivate
cd ..

# ---- 3. Prepare Frontend ----
echo "[3/4] Preparing Frontend..."
cd frontend
if [ ! -d "node_modules" ]; then
    echo "Installing frontend dependencies..."
    npm install
fi

# Start Frontend in background
echo "Starting Frontend (Port 5173)..."
npm run dev -- --host &
FRONTEND_PID=$!
cd ..

# ---- 4. Cleanup and Wait ----
echo ""
echo "============================================"
echo "   All services launched!"
echo ""
echo "   ML Engine:  http://localhost:8001"
echo "   Backend:    http://localhost:5000"
echo "   Frontend:   http://localhost:5173"
echo ""
echo "   Press Ctrl+C to stop all services."
echo "============================================"

# Handle termination
trap "kill $BACKEND_PID $ML_PID $FRONTEND_PID; exit" INT TERM
wait
