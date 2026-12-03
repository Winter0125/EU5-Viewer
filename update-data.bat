@echo off
cd /d "%~dp0"
echo ==========================================
echo   Parsing EU5 game data and UI icons...
echo ==========================================
echo.
call npm run parse
if errorlevel 1 (
  echo.
  echo [Error] Data parsing failed.
  pause
  exit /b 1
)
echo.
echo [Done] EU5 dataset updated successfully!
pause
