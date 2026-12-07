param([ValidateSet('setup','backup','inspect','test','preview','restore','history','schedule')][string]$Mode='backup',[string]$File,[string]$Collection,[string]$RestoreKey)
$ErrorActionPreference='Stop'
$Root=Join-Path $env:LOCALAPPDATA 'ZadBackup'
$Config=Join-Path $Root 'settings.json'
$Output=Join-Path $Root 'archives'
New-Item -ItemType Directory -Force -Path $Root,$Output | Out-Null
if($Mode -eq 'setup'){
 $Key=Read-Host 'Path to READ-ONLY service account JSON (zad-push)'
 $Key=$Key.Trim('"'); if(!(Test-Path -LiteralPath $Key -PathType Leaf)){throw 'Key file not found'}
 $Key=(Resolve-Path -LiteralPath $Key).Path
 $pass=Read-Host 'Backup password (at least 16 characters; save it offline)' -AsSecureString
 $again=Read-Host 'Repeat password' -AsSecureString
 $p=[System.Net.NetworkCredential]::new('', $pass).Password
 $a=[System.Net.NetworkCredential]::new('', $again).Password
 if($p.Length -lt 16 -or $p -cne $a){throw 'Passwords do not match or too short'}
 if(Test-Path $Config){throw 'Setup already exists. Preserve your original password and settings.'}
 @{key=$Key;password=($pass | ConvertFrom-SecureString)} | ConvertTo-Json | Set-Content -Encoding UTF8 $Config
 Write-Host "Setup saved locally in $Root"; exit
}
if($Mode -eq 'history'){if(Test-Path (Join-Path $Output 'history.jsonl')){Get-Content (Join-Path $Output 'history.jsonl') -Tail 20}; Write-Host $Output; exit}
if($Mode -eq 'schedule'){
 if(!(Test-Path $Config)){throw 'Run setup first'}
 $Action=New-ScheduledTaskAction -Execute 'powershell.exe' -Argument ('-NoProfile -NonInteractive -ExecutionPolicy Bypass -File "'+$PSCommandPath+'" -Mode backup')
 $Trigger=New-ScheduledTaskTrigger -Daily -At 8pm
 $Principal=New-ScheduledTaskPrincipal -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
 $Settings=New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 50)
 Register-ScheduledTask -TaskName 'ZadDailyBackup' -Action $Action -Trigger $Trigger -Principal $Principal -Settings $Settings -Force | Out-Null
 Write-Host 'Daily task: 8 PM, runs when this Windows user is logged in.'; exit
}
if(!(Test-Path $Config)){throw 'Run setup first'}
$c=Get-Content -Raw $Config | ConvertFrom-Json
$env:ZAD_BACKUP_DIR=$Output
$env:ZAD_BACKUP_KEY=$c.key
$env:ZAD_BACKUP_PASSWORD=[System.Net.NetworkCredential]::new('',($c.password | ConvertTo-SecureString)).Password
try {
 if($Mode -ne 'backup' -and !$File){$File=Read-Host 'Path to .zadbackup file';$File=$File.Trim('"')}
 if($Mode -in @('preview','restore') -and !$Collection){$Collection=Read-Host 'Exact collection name'}
 $argsList=@($Mode); if($Mode -ne 'backup'){$argsList+=@($File);if($Collection){$argsList+=@($Collection)}}
 if($Mode -eq 'restore'){
  if(!$RestoreKey){$RestoreKey=(Read-Host 'Path to separate authorized WRITE service account JSON').Trim('"')}
  $env:ZAD_RESTORE_KEY=$RestoreKey
  & node (Join-Path $PSScriptRoot 'run.mjs') preview $File $Collection
  if($LASTEXITCODE -ne 0){throw 'Preview failed'}
  $Confirm=Read-Host "To create missing documents only, type RESTORE-$Collection"
  if($Confirm -cne "RESTORE-$Collection"){throw 'Cancelled'}
  $argsList+=@($Confirm)
 }
 & node (Join-Path $PSScriptRoot 'run.mjs') @argsList
 $result=$LASTEXITCODE
 if($Mode -eq 'backup' -and [Environment]::UserInteractive){
  try {Add-Type -AssemblyName System.Windows.Forms;Add-Type -AssemblyName System.Drawing;$tray=New-Object System.Windows.Forms.NotifyIcon;$tray.Icon=[System.Drawing.SystemIcons]::Information;$tray.Visible=$true;$tray.BalloonTipTitle='Zad backup';$tray.BalloonTipText=if($result -eq 0){'Backup saved locally.'}else{'Backup failed. Check local history.'};$tray.ShowBalloonTip(4000);Start-Sleep -Seconds 5;$tray.Dispose()}catch{}
 }
 exit $result
} finally {Remove-Item Env:ZAD_BACKUP_PASSWORD,Env:ZAD_BACKUP_KEY,Env:ZAD_RESTORE_KEY -ErrorAction SilentlyContinue}
