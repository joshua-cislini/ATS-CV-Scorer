@echo off
setlocal
cd /d "%~dp0"
set PORT=8080

where python3 >nul 2>nul
if %errorlevel%==0 (
  start "" "http://127.0.0.1:%PORT%"
  python3 serve.py %PORT%
  goto :eof
)

where python >nul 2>nul
if %errorlevel%==0 (
  start "" "http://127.0.0.1:%PORT%"
  python serve.py %PORT%
  goto :eof
)

echo Python 3 is required to run the local static server.
pause
