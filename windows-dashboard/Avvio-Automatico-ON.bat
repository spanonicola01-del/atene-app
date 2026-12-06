@echo off
rem Avvia la dashboard in background a ogni accesso a Windows
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1" -InstallStartup
pause
