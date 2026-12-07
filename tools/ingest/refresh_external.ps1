param(
  [Parameter(Mandatory=$true)][string]$PrivateCache,
  [switch]$RegisterDaily,
  [string]$DailyAt = "06:00"
)
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$cache = [System.IO.Path]::GetFullPath($PrivateCache)
if ($cache.StartsWith($repo + '\',[System.StringComparison]::OrdinalIgnoreCase) -or $cache -eq $repo) { throw 'Private cache must be outside the repository' }
if ($RegisterDaily) {
  $action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument ('-NoProfile -File "{0}" -PrivateCache "{1}"' -f $PSCommandPath,$cache)
  $trigger = New-ScheduledTaskTrigger -Daily -At ([datetime]::ParseExact($DailyAt,'HH:mm',[System.Globalization.CultureInfo]::InvariantCulture))
  $settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -StartWhenAvailable
  Register-ScheduledTask -TaskName 'UMAKING External Reference Refresh' -Action $action -Trigger $trigger -Settings $settings -Description 'Local private U-tools reference refresh' -User ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -Force
  return
}
New-Item -ItemType Directory -Force -Path $cache | Out-Null
$log=Join-Path $cache ('refresh-'+(Get-Date -Format yyyyMMdd-HHmmss)+'.log')
$failed=$false
try {
  & node (Join-Path $PSScriptRoot 'refresh_utools.mjs') (Join-Path $cache 'mirror') *>> $log
  if ($LASTEXITCODE -ne 0) { $failed=$true }
} catch { $_ | Out-File -Append $log; $failed=$true }
try {
  & python (Join-Path $PSScriptRoot 'refresh_utools_full.py') (Join-Path $cache 'original') *>> $log
  if ($LASTEXITCODE -ne 0) { $failed=$true }
} catch { $_ | Out-File -Append $log; $failed=$true }
if ($failed) { exit 1 }
