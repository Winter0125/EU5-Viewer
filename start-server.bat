@echo off
cd /d "%~dp0"
echo ==========================================
echo   Starting EU5 Viewer local server...
echo   URL: http://localhost:5173/
echo   Close this window or press Ctrl+C to stop.
echo ==========================================
echo.
if not exist "node_modules" (
  echo [Info] Installing npm dependencies...
  call npm install
  if errorlevel 1 (
    echo [Error] npm install failed.
    pause
    exit /b 1
  )
)
call npx vite --port 5173 --open
if errorlevel 1 (
  echo.
  echo [Error] Failed to start Vite server.
  pause
)
