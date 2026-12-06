@echo off
rem Webcam e microfono dal vivo nella dashboard
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1" -DisableWebcam
pause
