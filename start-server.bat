@echo off
title Meya Meya Web Server
echo Starting Meya Meya Platform Server on http://localhost:5173/ ...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1" -Port 5173
pause
