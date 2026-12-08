@echo off
chcp 65001 >nul
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo Para ver el catalogo en tu PC necesitas Node.js: https://nodejs.org
  echo En GitHub Pages no hace falta, alli se actualiza solo.
  echo.
  pause
  exit /b 1
)

node generar.js
if errorlevel 1 (
  pause
  exit /b 1
)

start "" "index.html"
echo.
echo Se abrio el catalogo en tu navegador.
pause
