@echo off
rem Blocca l'accesso dal telefono e revoca i telefoni collegati
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1" -DisablePhone
pause
