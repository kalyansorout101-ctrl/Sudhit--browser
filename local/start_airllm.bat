@echo off
setlocal
cd /d "%~dp0"
where python >nul 2>nul
if errorlevel 1 (
  echo Python 3.11+ was not found. Install Python, then retry.
  pause
  exit /b 1
)
echo SUDHIT AirLLM local adapter
echo First install: python -m pip install -r requirements-airllm.txt
echo Default model: Qwen/Qwen2.5-0.5B-Instruct (downloads model files on first use)
set /p MODEL=Model ID [Qwen/Qwen2.5-0.5B-Instruct]:
if "%MODEL%"=="" set MODEL=Qwen/Qwen2.5-0.5B-Instruct
set SUDHIT_AIRLLM_MODEL=%MODEL%
python airllm_server.py
pause
