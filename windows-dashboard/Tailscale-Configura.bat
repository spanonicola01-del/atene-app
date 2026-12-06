@echo off
rem Configura Tailscale per usare la dashboard anche fuori casa
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1" -SetupTailscale
pause
