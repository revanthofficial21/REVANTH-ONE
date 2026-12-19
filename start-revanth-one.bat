@echo off
REM REVANTH ONE - starts the backend and the frontend in two windows.
setlocal
cd /d "%~dp0"
if not exist "server\node_modules" (
  echo Installing dependencies for the first time...
  call npm run install:all
)
start "REVANTH ONE backend" cmd /k "cd /d %~dp0server && npm run dev"
start "REVANTH ONE frontend" cmd /k "cd /d %~dp0client && npm run dev"
echo.
echo REVANTH ONE is starting. Open http://localhost:5173 in Chrome or Edge.
echo Close both windows to stop it.
pause
