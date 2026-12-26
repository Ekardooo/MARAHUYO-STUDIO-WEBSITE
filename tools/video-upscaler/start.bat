@echo off
rem Sets everything up on the first run, then starts the app. For Windows.
cd /d "%~dp0"

if exist .venv\Scripts\python.exe goto ready
py -3 -c "import sys; sys.exit(sys.version_info < (3, 10))" 2>nul && py -3 -m venv .venv && goto ready
python -c "import sys; sys.exit(sys.version_info < (3, 10))" 2>nul && python -m venv .venv && goto ready
echo Python 3.10 or newer is needed: https://www.python.org/downloads/
pause
exit /b 1

:ready
.venv\Scripts\python -m pip install --quiet --disable-pip-version-check -r requirements.txt
if errorlevel 1 goto failed
.venv\Scripts\python setup_tools.py
if errorlevel 1 echo Setup is not complete. The app will show what is missing.
.venv\Scripts\python -m app %*
if errorlevel 1 goto failed
exit /b 0

:failed
pause
exit /b 1
