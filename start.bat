@echo off
title Launching Whack-A-Mole Game
cd /d "%~dp0"
echo =======================================================
echo   Starting Whack-A-Mole...
echo =======================================================
echo.

:: Runs the pre-built game in dist\ with Windows' own PowerShell, so no
:: Node.js or install step is needed. Rebuild dist\ (npm run build) and
:: commit it whenever the game changes, or this will serve the old version.
if not exist "dist\index.html" (
    echo The built game is missing: dist\index.html
    echo Run "npm run build" on a machine with Node.js, then try again.
    pause
    exit /b 1
)

echo [1/2] Starting local server...
start "WhackAMole_Server" /min powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1"

timeout /t 2 /nobreak >nul

echo [2/2] Opening browser...
start http://localhost:5173

echo Game is running! Keep this window open during play.
echo Press any key here to stop the game.

pause >nul

:: Kill the server window on exit
taskkill /FI "WINDOWTITLE eq WhackAMole_Server*" /F /T >nul 2>&1
