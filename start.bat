@echo off
title Launching Whack-A-Mole Game
echo =======================================================
echo   Starting Whack-A-Mole Local Server & Game...
echo =======================================================
echo.

if not exist node_modules (
    echo [1/3] Installing dependencies...
    call npm install
) else (
    echo [1/3] Dependencies found!
)

echo [2/3] Starting Vite server...
start /min "WhackAMole_Server" cmd /c "npm run dev"

echo [3/3] Waiting for server...
timeout /t 3 /nobreak >nul

echo Opening browser...
start http://localhost:5173

echo Game is running! Keep this window open during play.

pause >nul

:: Kill the specific window named WhackAMole_Server on exit
taskkill /FI "WINDOWTITLE eq WhackAMole_Server*" /F /T >nul 2>&1

