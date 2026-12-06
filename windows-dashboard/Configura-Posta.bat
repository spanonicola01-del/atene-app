@echo off
rem Collega la tua casella email alla dashboard (sola lettura)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1" -SetupMail
pause
