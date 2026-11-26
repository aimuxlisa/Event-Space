# Полная проверка перед отметкой задачи (TASKS-GUIDE, TESTING §3).
# Использование: .\scripts\check.ps1          — типы, тесты, сборка
#                .\scripts\check.ps1 -E2E     — плюс браузерные проверки в Chrome и Edge
param([switch]$E2E)
$root = Split-Path -Parent $PSScriptRoot
$env:PYTHONUTF8 = '1'
$results = [System.Collections.Generic.List[object]]::new()

function Invoke-Step([string]$Name, [string]$Dir, [scriptblock]$Cmd) {
  Write-Host "`n=== $Name ===" -ForegroundColor Cyan
  Push-Location $Dir
  try { & $Cmd; $code = $LASTEXITCODE } catch { Write-Host $_ -ForegroundColor Red; $code = 1 } finally { Pop-Location }
  $results.Add([pscustomobject]@{ Step = $Name; Result = $(if ($code -eq 0) { 'OK' } else { "ОШИБКА ($code)" }) })
}

& "$PSScriptRoot\db.ps1" status *> $null
if ($LASTEXITCODE -ne 0) { & "$PSScriptRoot\db.ps1" start | Out-Null }

$fe = Join-Path $root 'frontend'
$be = Join-Path $root 'backend'
$py = Join-Path $be '.venv\Scripts\python.exe'

Invoke-Step 'Типы (frontend)'    $fe { npm run --silent typecheck }
Invoke-Step 'Тесты (frontend)'   $fe { npm run --silent test }
Invoke-Step 'Сборка (frontend)'  $fe { npm run --silent build }
Invoke-Step 'Тесты (backend)'    $be { & $py -m pytest }
if ($E2E) { Invoke-Step 'Браузер (Chrome, Edge)' $fe { npx playwright test } }

Write-Host ''
$results | Format-Table -AutoSize
if ($results | Where-Object { $_.Result -ne 'OK' }) { exit 1 } else { Write-Host 'Все проверки пройдены.' -ForegroundColor Green; exit 0 }
