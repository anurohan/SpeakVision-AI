$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$appUrl = 'http://localhost:5173/'
try {
 $page = Invoke-WebRequest -Uri $appUrl -UseBasicParsing -TimeoutSec 2
} catch { $page = $null }
if ($page -and $page.Content -match '<title>SpeakVision AI') {
 Start-Process $appUrl
 return
}
if (!(Test-Path .venv/Scripts/python.exe)) { py -3.11 -m venv .venv }
$python = (Resolve-Path .venv/Scripts/python.exe).Path
if (!(Test-Path .venv/Lib/site-packages/faster_whisper)) { & $python -m pip install -r backend/requirements.txt; if ($LASTEXITCODE) { throw 'Dependency install failed' } }
if (!(Test-Path frontend/node_modules/vite)) { npm.cmd ci --prefix frontend; if ($LASTEXITCODE) { throw 'npm ci failed' } }
Push-Location backend
try {
 if (!(Test-Path .env)) { Copy-Item .env.example .env }
 if ($env:TTS_URL -eq 'kokoro' -or (!$env:TTS_URL -and (Select-String -Quiet -Path .env -Pattern '^TTS_URL=kokoro$'))) {
  try {
   if (!(Test-Path ../.venv/Lib/site-packages/kokoro_onnx)) {
    & $python -m pip install 'kokoro-onnx==0.4.9'
    if ($LASTEXITCODE) { throw 'Voice package install failed' }
   }
   New-Item -ItemType Directory -Force data | Out-Null
   $assets = @{
    'kokoro-v1.0.int8.onnx'='6E742170D309016E5891A994E1CE1559C702A2CCD0075E67EF7157974F6406CB'
    'voices-v1.0.bin'='BCA610B8308E8D99F32E6FE4197E7EC01679264EFED0CAC9140FE9C29F1FBF7D'
   }
   foreach ($file in $assets.Keys) {
    if (!(Test-Path "data/$file")) {
     Write-Host "Downloading local speech model: $file"
     curl.exe -fLsS --retry 2 "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/$file" -o "data/$file.part"
     if ($LASTEXITCODE -or (Get-FileHash "data/$file.part").Hash -ne $assets[$file]) { throw 'Voice model download failed' }
     Move-Item -LiteralPath "data/$file.part" -Destination "data/$file"
    }
   }
  } catch {
   Write-Warning "$_ Using Windows voices for this launch."
   $env:TTS_URL='windows'
  }
 }
 $chatUrl = $env:CHAT_URL
 if (!$chatUrl -and (Test-Path .env)) {
  $chatUrl = (Get-Content .env | Where-Object { $_ -match '^CHAT_URL=' } | Select-Object -Last 1) -replace '^CHAT_URL=', ''
 }
 if ($chatUrl -match '^http://(127\.0\.0\.1|localhost):11434/') {
  try {
   Invoke-RestMethod 'http://127.0.0.1:11434/api/tags' -TimeoutSec 2 | Out-Null
  } catch {
   if (Get-Command ollama.exe -ErrorAction SilentlyContinue) {
    Start-Process ollama.exe -ArgumentList serve -WindowStyle Hidden
   } else { Write-Warning 'Configured local AI needs Ollama. See README.md.' }
  }
 }
 & $python -m alembic upgrade head
 if ($LASTEXITCODE) { throw 'Migration failed' }
 & $python seed.py
 if ($LASTEXITCODE) { throw 'Seeding failed' }
 $server = $null
 $port = 8000
 function Test-SpeakVisionApi([int]$PortNumber) {
  try {
   $schema = Invoke-RestMethod "http://127.0.0.1:$PortNumber/openapi.json" -TimeoutSec 2
   return ($schema.info.title -eq 'SpeakVision AI' -and $null -ne $schema.paths.'/api/home')
  } catch { return $false }
 }
 if (!(Test-SpeakVisionApi $port)) {
  $listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, $port)
  try { $listener.Start() } catch {
   $listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 0)
   $listener.Start()
   $port = $listener.LocalEndpoint.Port
  } finally { $listener.Stop() }
  $server = Start-Process -FilePath $python -ArgumentList '-m','uvicorn','main:app','--no-access-log','--host','127.0.0.1','--port',"$port" -WindowStyle Hidden -WorkingDirectory $PWD.Path -PassThru -RedirectStandardError "$PWD/server.log"
 }
} finally { Pop-Location }
$previousTarget = $env:SPEAKVISION_API
try {
 $env:SPEAKVISION_API = "http://127.0.0.1:$port"
 $deadline = (Get-Date).AddSeconds(45)
 while (!(Test-SpeakVisionApi $port)) {
  if (($server -and $server.HasExited) -or (Get-Date) -gt $deadline) { throw 'API did not become ready. See backend/server.log' }
  Start-Sleep -Milliseconds 300
 }
 Write-Host "SpeakVision API ready: $env:SPEAKVISION_API"
 npm.cmd --prefix frontend run dev -- --open
 if ($LASTEXITCODE) { throw 'Frontend failed. Check whether port 5173 is already in use.' }
} finally {
 $env:SPEAKVISION_API = $previousTarget
 if ($server -and !$server.HasExited) { taskkill.exe /PID $server.Id /T /F | Out-Null }
}
