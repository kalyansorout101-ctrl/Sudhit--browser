@echo off
setlocal
cd /d "%~dp0"
where python >nul 2>nul
if errorlevel 1 (
  echo Python was not found.
  pause
  exit /b 1
)
for /f %%i in ('python -c "import secrets; print(secrets.token_urlsafe(32))"') do set SUDHIT_DESKTOP_TOKEN=%%i
echo.
echo Copy this one-time local bridge token into SUDHIT Browser:
echo %SUDHIT_DESKTOP_TOKEN%
echo.
echo The bridge binds to 127.0.0.1 only. Press Ctrl+C to stop it.
python -m pip show pyautogui >nul 2>nul
if errorlevel 1 (
  echo Install first: python -m pip install -r requirements-desktop.txt
  pause
  exit /b 1
)
python desktop_bridge.py
pause
