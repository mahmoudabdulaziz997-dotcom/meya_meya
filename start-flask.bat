@echo off
title Meya Meya Flask Backend
echo ========================================================
echo   Starting Meya Meya Flask Backend with Supabase Auth
echo ========================================================
cd /d "%~dp0backend"

where python >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Python is not installed or not in your PATH.
    echo Please download and install Python from https://www.python.org/downloads/
    echo Make sure to check "Add Python to PATH" during installation.
    pause
    exit /b 1
)

if not exist venv (
    echo Creating Python virtual environment...
    python -m venv venv
)

echo Activating virtual environment...
call venv\Scripts\activate.bat

echo Installing/Checking dependencies...
pip install -r requirements.txt

echo.
echo Starting Flask Backend on http://localhost:5000 ...
python app.py
pause
