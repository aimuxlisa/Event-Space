# Запуск всего для разработки: PostgreSQL, API (порт 8000) и сайт (порт 5173).
# API и сайт открываются в отдельных окнах PowerShell; закрытие окна останавливает процесс.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$env:PYTHONUTF8 = '1'

& "$PSScriptRoot\db.ps1" status *> $null
if ($LASTEXITCODE -ne 0) {
  Write-Host 'Запускаю PostgreSQL...'
  & "$PSScriptRoot\db.ps1" start
  if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL не запустился. Журнал: C:\dev\pgdata\server.log' }
}

$backend = Join-Path $root 'backend'
$frontend = Join-Path $root 'frontend'
Start-Process powershell -WorkingDirectory $backend -ArgumentList '-NoExit', '-Command', '$env:PYTHONUTF8=''1''; $Host.UI.RawUI.WindowTitle=''EventSpace API''; .\.venv\Scripts\python.exe -m alembic upgrade head; .\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000'
Start-Process powershell -WorkingDirectory $frontend -ArgumentList '-NoExit', '-Command', '$Host.UI.RawUI.WindowTitle=''EventSpace сайт''; npm run dev'

Write-Host ''
Write-Host 'Сайт:          http://localhost:5173'
Write-Host 'Витрина:       http://localhost:5173/dev/ui'
Write-Host 'API:           http://localhost:5173/api/health'
Write-Host 'Документы API: http://127.0.0.1:8000/api/docs'
