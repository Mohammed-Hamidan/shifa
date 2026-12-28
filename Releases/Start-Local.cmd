@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0Start-SHIFA.ps1"
if errorlevel 1 (
    pause
    exit /b 1
)
start "" "http://127.0.0.1:8130/login"
