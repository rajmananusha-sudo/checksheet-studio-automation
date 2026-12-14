@echo off
title Civil Checksheet Studio - Public Launcher
cd /d "%~dp0"
echo Starting local server on port 4180...
start "Checksheet Server (4180)" cmd /k "cd /d %~dp0 && node server.js"
timeout /t 2 /nobreak > nul
where cloudflared >nul 2>nul
if %errorlevel%==0 (
  echo Starting Cloudflare Public HTTPS Tunnel...
  echo Copy the https://....trycloudflare.com URL shown below to share with any Mobile or PC!
  cloudflared tunnel --url http://localhost:4180 --no-autoupdate
) else (
  echo cloudflared not found. Server is running locally on http://localhost:4180
  pause
)
