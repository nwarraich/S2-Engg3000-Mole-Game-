#!/bin/bash

# Change directory to the folder where this script lives
cd "$(dirname "$0")"

echo "======================================================="
echo "   Starting Whack-A-Mole Local Server & Game..."
echo "======================================================="
echo ""

if [ ! -d "node_modules" ]; then
    echo "[1/3] Installing dependencies..."
    npm install
else
    echo "[1/3] Dependencies found!"
fi

echo "[2/3] Starting Vite server..."
npm run dev &

echo "[3/3] Waiting for server to boot..."
sleep 3

echo "Opening browser..."
open http://localhost:5173

echo "======================================================="
echo "   Game is running! Leave this window open while playing."
echo "======================================================="
