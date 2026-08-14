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
VITE_PID=$! # Store the Process ID of Vite

# When this script exits or receives Ctrl+C, kill the background Vite process
trap "kill $VITE_PID 2>/dev/null" EXIT

echo "[3/3] Waiting for server to boot..."
sleep 3

echo "Opening browser..."
open http://localhost:5173

echo "Game is running! Press Ctrl+C in this window to stop."
wait $VITE_PID # Keep script alive until you press Ctrl+C
