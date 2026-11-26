# Управление локальным PostgreSQL (conda-forge, без службы Windows).
# Использование: .\scripts\db.ps1 start | stop | status
param([ValidateSet('start','stop','status')][string]$Action = 'status')
$bin  = 'C:\dev\pg\Library\bin'
$data = 'C:\dev\pgdata'
$log  = Join-Path $data 'server.log'
switch ($Action) {
  'start'  { & "$bin\pg_ctl.exe" -D $data -l $log -w start }
  'stop'   { & "$bin\pg_ctl.exe" -D $data -m fast -w stop }
  'status' { & "$bin\pg_ctl.exe" -D $data status }
}
exit $LASTEXITCODE
