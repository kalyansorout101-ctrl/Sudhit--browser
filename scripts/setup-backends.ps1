param(
  [switch]$InstallAirLLM
)
$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$UserData = if ($env:SUDHIT_USER_DATA_DIR) { $env:SUDHIT_USER_DATA_DIR } else { Join-Path $env:APPDATA "sudhit-browser" }
$Root = Join-Path $UserData "backends"
$OpenClaw = Join-Path $Root "openclaw"
$Omni = Join-Path $Root "omnirouter"
$Air = Join-Path $Root "airllm"
$Temp = Join-Path $env:TEMP "sudhit-backend-setup"
New-Item -ItemType Directory -Force -Path $Root, $Temp | Out-Null

Write-Host "SUDHIT backend setup" -ForegroundColor Cyan
Write-Host "Install root: $Root"
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "Node.js is required. Install Node.js 22.19 or later, then rerun this script." }
$NodeVersionText = & node -p "process.versions.node"
try { $NodeVersion = [version]$NodeVersionText } catch { throw "Could not read the Node.js version." }
if ($NodeVersion -lt [version]"22.19.0") { throw "OpenClaw requires Node.js 22.19.0 or later. Found $NodeVersionText." }
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { throw "npm is required but was not found on PATH." }
$Python = $null
if (Get-Command py -ErrorAction SilentlyContinue) {
  try { & py -3.11 --version | Out-Null; $Python = "py -3.11" } catch {}
}
if (-not $Python -and (Get-Command python -ErrorAction SilentlyContinue)) {
  $version = & python -c "import sys;print(f'{sys.version_info.major}.{sys.version_info.minor}')"
  if ($version -eq "3.11") { $Python = "python" }
}
if (-not $Python) { throw "Python 3.11 is required for OmniRouter and AirLLM. Install Python 3.11 and rerun." }

Write-Host "1/3 Installing OpenClaw runtime..." -ForegroundColor Yellow
New-Item -ItemType Directory -Force -Path $OpenClaw | Out-Null
& npm install --prefix $OpenClaw --no-audit --no-fund "openclaw@2026.12.15"
if ($LASTEXITCODE -ne 0) { throw "OpenClaw installation failed." }
$OpenClawMjs = Join-Path $OpenClaw "node_modules\openclaw\openclaw.mjs"
$OpenClawState = Join-Path $UserData "openclaw-state"
$OpenClawConfig = Join-Path $UserData "openclaw-managed.json"
New-Item -ItemType Directory -Force -Path $OpenClawState | Out-Null
$env:OPENCLAW_STATE_DIR = $OpenClawState
$env:OPENCLAW_CONFIG_PATH = $OpenClawConfig
$env:OPENCLAW_GATEWAY_PORT = "18789"
$OpenClawBootstrap = @{
  gateway = @{ mode = "local" }
  plugins = @{ entries = @{ "browser" = @{ enabled = $true }; "cua-computer" = @{ enabled = $true } } }
} | ConvertTo-Json -Depth 8
$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($OpenClawConfig, $OpenClawBootstrap, $Utf8NoBom)
Write-Host "Checking OpenClaw CUA Computer driver support..." -ForegroundColor Yellow
& node $OpenClawMjs doctor --lint --only cua-computer/driver-artifacts
if ($LASTEXITCODE -ne 0) {
  Write-Warning "CUA driver check did not pass. OpenClaw will still be installed; desktop control may need a separate driver or permission step."
}

Write-Host "2/3 Installing OmniRouter backend (headless; UI is not opened)..." -ForegroundColor Yellow
if (-not (Test-Path (Join-Path $Omni "backend\main.py"))) {
  $Archive = Join-Path $Temp "omnirouter.zip"
  $Extract = Join-Path $Temp "omnirouter-src"
  if (Test-Path $Extract) { Remove-Item $Extract -Recurse -Force }
  Invoke-WebRequest "https://github.com/OmniDimen/OmniRouter/archive/0e2cd1ef8e5d1594527e36a7ddc09b9635ad81de.zip" -OutFile $Archive
  Expand-Archive $Archive -DestinationPath $Extract -Force
  $Source = Join-Path $Extract "OmniRouter-0e2cd1ef8e5d1594527e36a7ddc09b9635ad81de"
  if (-not (Test-Path $Source)) { throw "OmniRouter source archive had an unexpected layout." }
  New-Item -ItemType Directory -Force -Path $Omni | Out-Null
  Copy-Item (Join-Path $Source "*") $Omni -Recurse -Force
}
$HeadlessSource = Join-Path $PSScriptRoot "..\runtime\omnirouter\headless.py"
Copy-Item $HeadlessSource (Join-Path $Omni "sudhit_headless.py") -Force
$OmniPython = Join-Path $Omni ".venv\Scripts\python.exe"
if (-not (Test-Path $OmniPython)) {
  if ($Python -eq "py -3.11") { & py -3.11 -m venv (Join-Path $Omni ".venv") } else { & python -m venv (Join-Path $Omni ".venv") }
}
& $OmniPython -m pip install --upgrade pip
& $OmniPython -m pip install -r (Join-Path $Omni "requirements.txt")
if ($LASTEXITCODE -ne 0) { throw "OmniRouter dependencies failed to install." }

Write-Host "3/3 AirLLM adapter" -ForegroundColor Yellow
if ($InstallAirLLM) {
  New-Item -ItemType Directory -Force -Path $Air | Out-Null
  $AirPython = Join-Path $Air ".venv\Scripts\python.exe"
  if (-not (Test-Path $AirPython)) {
    if ($Python -eq "py -3.11") { & py -3.11 -m venv (Join-Path $Air ".venv") } else { & python -m venv (Join-Path $Air ".venv") }
  }
  & $AirPython -m pip install --upgrade pip
  & $AirPython -m pip install airllm
  if ($LASTEXITCODE -ne 0) { throw "AirLLM installation failed. Check the GPU/PyTorch instructions for this PC." }
  Write-Host "AirLLM package installed. Model weights are NOT downloaded until a model is selected." -ForegroundColor Green
} else {
  Write-Host "AirLLM not installed. Rerun with -InstallAirLLM after checking this PC's GPU and PyTorch compatibility." -ForegroundColor DarkYellow
}

Write-Host ""
Write-Host "Backend setup completed." -ForegroundColor Green
Write-Host "OpenClaw and OmniRouter are installed. AirLLM is optional and model weights are downloaded only when selected."
Write-Host "Do not expose the local backend ports to your LAN or the public internet."
