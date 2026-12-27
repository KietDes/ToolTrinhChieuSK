@echo off
title TKUP Show - GIU CUA SO NAY MO trong suot su kien
cd /d "%~dp0"
set "NODE=%~dp0tools\node\node.exe"
if exist "%NODE%" goto run
where node >nul 2>nul
if errorlevel 1 (
  echo Khong tim thay Node.js. Hay tai ban day du cua TKUP Show ^(co san thu muc tools^) hoac cai Node.js tu https://nodejs.org
  pause
  exit /b 1
)
set "NODE=node"
:run
"%NODE%" server.js
if errorlevel 1 pause
