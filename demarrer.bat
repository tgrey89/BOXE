@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js est absent : installe la version LTS depuis nodejs.org, puis relance.
  pause
  exit /b 1
)
start "" http://localhost:8080
node serveur.js
pause
