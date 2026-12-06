@echo off
rem Permette di aprire la dashboard dal telefono (stessa rete Wi-Fi)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1" -EnablePhone
pause
