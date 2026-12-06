@echo off
rem Installa e configura Chrome Remote Desktop (controllo del PC dal telefono)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1" -SetupRemoteDesktop
pause
