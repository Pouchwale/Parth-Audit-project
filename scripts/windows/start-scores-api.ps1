<#
.SYNOPSIS
  Keeps the scores API (npm run scores-api) and its ngrok tunnel running on the plant's PC, and
  starts again whichever of the two stops (REQUIREMENTS 488, docs\scores-api.md).

.DESCRIPTION
  Every 15 seconds: nothing listening on the port, the API is started; no ngrok for that port, the
  tunnel is started. What already runs is left alone. Logs: the logs folder beside this code.

.PARAMETER DcrsFolder
  The DCRS folder whose database is read. This folder unless given.

.PARAMETER Install
  Makes Windows run this whenever this account signs in: a Task Scheduler task, with no window and
  without administrator rights. Starts nothing itself: Start-ScheduledTask "DCRS scores API".

.PARAMETER Remove
  Takes that task away again.

.PARAMETER Stop
  Stops this script, the API and the tunnel.
#>
[CmdletBinding()]
param([string]$DcrsFolder, [int]$Port = 4105, [switch]$Install, [switch]$Remove, [switch]$Stop)

$ErrorActionPreference = 'Stop'
$task = 'DCRS scores API'
$repo = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).Path
if (-not $DcrsFolder) { $DcrsFolder = $repo }
$logs = Join-Path $repo 'logs'

function Get-Api {
  $owner = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty OwningProcess
  if ($owner) { Get-CimInstance Win32_Process -Filter "ProcessId=$owner" }
}
function Get-Tunnel { Get-CimInstance Win32_Process -Filter "Name='ngrok.exe'" | Where-Object { $_.CommandLine -match "127\.0\.0\.1:$Port\b" } }
function Write-Log([string]$line) { Add-Content -LiteralPath (Join-Path $logs 'watch.log') -Encoding UTF8 -Value ('{0:yyyy-MM-dd HH:mm:ss} {1}' -f (Get-Date), $line) }

if ($Remove) { Unregister-ScheduledTask -TaskName $task -Confirm:$false; Write-Host "Removed the task ""$task""."; exit 0 }

if ($Install) {
  if (-not (Test-Path -LiteralPath (Join-Path $DcrsFolder 'backend\data\postgres-password'))) { throw "No DCRS database in $DcrsFolder." }
  $me = "$env:USERDOMAIN\$env:USERNAME"
  $shell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
  $argument = '--headless "' + $shell + '" -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + $PSCommandPath + '" -DcrsFolder "' + $DcrsFolder + '" -Port ' + $Port
  $action = New-ScheduledTaskAction -Execute (Join-Path $env:SystemRoot 'System32\conhost.exe') -Argument $argument -WorkingDirectory $repo
  $trigger = New-ScheduledTaskTrigger -AtLogOn -User $me
  $trigger.Delay = 'PT1M'
  $settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -Priority 5 -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
    -StartWhenAvailable -MultipleInstances IgnoreNew -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)
  $principal = New-ScheduledTaskPrincipal -UserId $me -LogonType Interactive -RunLevel Limited
  Register-ScheduledTask -TaskName $task -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Description "Keeps the DCRS scores API (port $Port) and its ngrok tunnel running: $PSCommandPath" -Force | Out-Null
  Write-Host "Registered ""$task"" for $me, one minute after signing in."
  exit 0
}

if ($Stop) {
  Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object { $_.ProcessId -ne $PID -and $_.CommandLine -match '-File\s+"?[^"]*start-scores-api\.ps1' -and $_.CommandLine -notmatch '-Stop' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
  Get-Tunnel | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
  $api = Get-Api
  if ($api -and $api.CommandLine -match 'scores-api\.ts') { Stop-Process -Id $api.ProcessId -Force }
  Write-Host 'Stopped.'
  exit 0
}

New-Item -ItemType Directory -Force $logs | Out-Null
$env:DCRS_FOLDER = $DcrsFolder
$env:SCORES_PORT = "$Port"
$started = $null
Write-Log "Watching the scores API on port $Port."
while ($true) {
  try {
    # An API still on its way up does not listen yet: it is not started twice.
    if (-not (Get-Api) -and (-not $started -or $started.HasExited)) {
      $started = Start-Process node -ArgumentList '--no-warnings=ExperimentalWarning', 'scripts/scores-api.ts' -WorkingDirectory $repo -WindowStyle Hidden -PassThru `
        -RedirectStandardOutput (Join-Path $logs 'scores-api.log') -RedirectStandardError (Join-Path $logs 'scores-api-errors.log')
      Write-Log "Started the API ($($started.Id))."
    }
    if (-not (Get-Tunnel)) {
      $tunnel = Start-Process ngrok -ArgumentList 'http', "127.0.0.1:$Port", '--inspect=false', '--log=stdout', '--log-level=warn' -WorkingDirectory $repo -WindowStyle Hidden -PassThru `
        -RedirectStandardOutput (Join-Path $logs 'ngrok.log') -RedirectStandardError (Join-Path $logs 'ngrok-errors.log')
      Write-Log "Started the tunnel ($($tunnel.Id))."
    }
  }
  catch { Write-Log "Could not start: $($_.Exception.Message)" }
  Start-Sleep -Seconds 15
}
