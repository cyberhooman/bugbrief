@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Please install Node.js 24 from https://nodejs.org and open this file again.
  pause
  exit /b 1
)
node.exe scripts/launch.mjs
if errorlevel 1 pause
