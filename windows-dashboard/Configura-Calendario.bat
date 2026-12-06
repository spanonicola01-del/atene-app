@echo off
rem Collega Google Calendar alla dashboard (sola lettura)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1" -SetupCalendar
pause
