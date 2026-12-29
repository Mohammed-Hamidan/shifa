@echo off
setlocal
echo SHIFA private test gateway for shifa.com.ly
echo Use only your own named tunnel. Keep this window open during testing.
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0Start-SHIFA.ps1" -ConnectTunnel -WindowPrompt
pause
