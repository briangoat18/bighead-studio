@echo off
rem Double click this file on Windows to open the studio.
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Get it free at https://nodejs.org then run this file again.
  pause
  exit /b 1
)
start "" http://localhost:4747
node server.js %*
pause
