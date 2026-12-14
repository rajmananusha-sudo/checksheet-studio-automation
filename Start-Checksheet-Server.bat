@echo off
title Civil Checksheet Studio Server
cd /d "%~dp0"
echo Starting Civil Checksheet Studio Server on port 4180...
node server.js
pause
