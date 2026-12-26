@echo off
setlocal
title SpeakVision AI
echo Starting SpeakVision AI... Keep this window open while practising.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1"
if errorlevel 1 (
    echo SpeakVision could not start. Check the error above.
    pause
    exit /b 1
)
