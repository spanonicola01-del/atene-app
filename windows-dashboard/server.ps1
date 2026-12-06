<#
  Dashboard Windows - server locale
  Serve la dashboard (cartella www) e un'API in sola lettura con le
  statistiche di sistema su http://localhost:<Port>/ .
  Nessuna dipendenza: usa solo PowerShell 5.1+ incluso in Windows.

  Uso:
    powershell -ExecutionPolicy Bypass -File server.ps1              # avvia
    powershell -ExecutionPolicy Bypass -File server.ps1 -InstallStartup
    powershell -ExecutionPolicy Bypass -File server.ps1 -UninstallStartup
    powershell -ExecutionPolicy Bypass -File server.ps1 -SetupMail   # configura la posta
    powershell -ExecutionPolicy Bypass -File server.ps1 -RemoveMail
    powershell -ExecutionPolicy Bypass -File server.ps1 -SetupCalendar   # collega Google Calendar
    powershell -ExecutionPolicy Bypass -File server.ps1 -RemoveCalendar
#>
param(
  [int]$Port = 8765,
  [switch]$InstallStartup,
  [switch]$UninstallStartup,
  [switch]$NoBrowser,
  [switch]$SetupMail,
  [switch]$RemoveMail,
  [switch]$SetupCalendar,
  [switch]$RemoveCalendar
)

$ErrorActionPreference = 'Stop'
$Root = Join-Path $PSScriptRoot 'www'
$StartupLnk = Join-Path ([Environment]::GetFolderPath('Startup')) 'Dashboard Windows.lnk'

. (Join-Path $PSScriptRoot 'mail.ps1')
if ($SetupMail) { Set-MailConfig; return }
if ($RemoveMail) { Remove-MailConfig; return }
. (Join-Path $PSScriptRoot 'calendar.ps1')
if ($SetupCalendar) { Set-CalendarConfig; return }
if ($RemoveCalendar) { Remove-CalendarConfig; return }

# ---------- Avvio automatico con Windows ----------
if ($InstallStartup) {
  $shell = New-Object -ComObject WScript.Shell
  $lnk = $shell.CreateShortcut($StartupLnk)
  $lnk.TargetPath = (Get-Command powershell.exe).Source
  $lnk.Arguments = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Port $Port -NoBrowser"
  $lnk.WorkingDirectory = $PSScriptRoot
  $lnk.WindowStyle = 7
  $lnk.Save()
  Write-Host "Avvio automatico attivato: $StartupLnk" -ForegroundColor Green
  return
}
if ($UninstallStartup) {
  if (Test-Path $StartupLnk) { Remove-Item $StartupLnk; Write-Host 'Avvio automatico disattivato.' -ForegroundColor Yellow }
  else { Write-Host 'Avvio automatico non era attivo.' }
  return
}

# ---------- Raccolta statistiche ----------
$script:Cores = [Environment]::ProcessorCount
$script:CpuName = (Get-CimInstance Win32_Processor | Select-Object -First 1).Name.Trim()

function Get-Stats {
  $os   = Get-CimInstance Win32_OperatingSystem
  $cpu  = Get-CimInstance Win32_PerfFormattedData_PerfOS_Processor -Filter "Name='_Total'"
  $net  = Get-CimInstance Win32_PerfFormattedData_Tcpip_NetworkInterface
  $disk = Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3'
  $bat  = Get-CimInstance Win32_Battery -ErrorAction SilentlyContinue | Select-Object -First 1

  $procs = Get-CimInstance Win32_PerfFormattedData_PerfProc_Process |
    Where-Object { $_.Name -ne '_Total' -and $_.Name -ne 'Idle' } |
    Sort-Object PercentProcessorTime -Descending |
    Select-Object -First 8 |
    ForEach-Object {
      [ordered]@{
        name = ($_.Name -replace '#\d+$', '')
        pid  = [int]$_.IDProcess
        cpu  = [math]::Round($_.PercentProcessorTime / $script:Cores, 1)
        memMB = [math]::Round($_.WorkingSetPrivate / 1MB, 0)
      }
    }

  $totalKB = [double]$os.TotalVisibleMemorySize
  $freeKB  = [double]$os.FreePhysicalMemory

  [ordered]@{
    time      = (Get-Date).ToString('o')
    computer  = $env:COMPUTERNAME
    user      = $env:USERNAME
    os        = $os.Caption
    cpuName   = $script:CpuName
    cores     = $script:Cores
    uptimeSec = [int]((Get-Date) - $os.LastBootUpTime).TotalSeconds
    cpu       = [int]$cpu.PercentProcessorTime
    memory    = [ordered]@{
      totalGB = [math]::Round($totalKB / 1MB, 1)
      usedGB  = [math]::Round(($totalKB - $freeKB) / 1MB, 1)
      percent = [math]::Round((($totalKB - $freeKB) / $totalKB) * 100, 0)
    }
    disks = @($disk | ForEach-Object {
      [ordered]@{
        drive   = $_.DeviceID
        label   = $_.VolumeName
        totalGB = [math]::Round($_.Size / 1GB, 0)
        freeGB  = [math]::Round($_.FreeSpace / 1GB, 0)
        percent = if ($_.Size) { [math]::Round((1 - $_.FreeSpace / $_.Size) * 100, 0) } else { 0 }
      }
    })
    network = [ordered]@{
      downKBs = [math]::Round((($net | Measure-Object BytesReceivedPersec -Sum).Sum) / 1KB, 1)
      upKBs   = [math]::Round((($net | Measure-Object BytesSentPersec -Sum).Sum) / 1KB, 1)
    }
    battery = if ($bat) { [ordered]@{ percent = [int]$bat.EstimatedChargeRemaining; charging = ($bat.BatteryStatus -eq 2) } } else { $null }
    processes = @($procs)
  }
}

# ---------- Server HTTP (solo localhost) ----------
$Mime = @{
  '.html' = 'text/html; charset=utf-8'; '.css' = 'text/css; charset=utf-8'
  '.js' = 'application/javascript; charset=utf-8'; '.json' = 'application/json; charset=utf-8'
  '.svg' = 'image/svg+xml'; '.png' = 'image/png'; '.ico' = 'image/x-icon'
}

function Send-Response($ctx, [int]$code, [byte[]]$bytes, [string]$type) {
  $res = $ctx.Response
  $res.StatusCode = $code
  $res.ContentType = $type
  $res.Headers.Add('Cache-Control', 'no-store')
  $res.Headers.Add('X-Content-Type-Options', 'nosniff')
  $res.ContentLength64 = $bytes.Length
  $res.OutputStream.Write($bytes, 0, $bytes.Length)
  $res.OutputStream.Close()
}

function Handle-Request($ctx) {
  $req = $ctx.Request
  if ($req.HttpMethod -ne 'GET') {
    Send-Response $ctx 405 ([Text.Encoding]::UTF8.GetBytes('Metodo non consentito')) 'text/plain'; return
  }
  # Accetta solo richieste dirette a localhost (protezione DNS rebinding)
  if ($req.Url.Host -ne 'localhost' -or -not $req.IsLocal) {
    Send-Response $ctx 403 ([Text.Encoding]::UTF8.GetBytes('Vietato')) 'text/plain'; return
  }
  $path = [Uri]::UnescapeDataString($req.Url.AbsolutePath)

  if ($path -eq '/api/calendar') {
    $json = Get-CalendarData | ConvertTo-Json -Depth 5 -Compress
    Send-Response $ctx 200 ([Text.Encoding]::UTF8.GetBytes($json)) $Mime['.json']; return
  }
  if ($path -eq '/api/mail') {
    $json = Get-MailData | ConvertTo-Json -Depth 5 -Compress
    Send-Response $ctx 200 ([Text.Encoding]::UTF8.GetBytes($json)) $Mime['.json']; return
  }

  if ($path -eq '/api/stats') {
    $json = Get-Stats | ConvertTo-Json -Depth 5 -Compress
    Send-Response $ctx 200 ([Text.Encoding]::UTF8.GetBytes($json)) $Mime['.json']; return
  }

  if ($path -eq '/') { $path = '/index.html' }
  $rootFull = [IO.Path]::GetFullPath($Root)
  $file = [IO.Path]::GetFullPath((Join-Path $rootFull ($path.TrimStart('/') -replace '/', '\')))
  # Protezione path traversal: il file deve stare dentro www
  if (-not $file.StartsWith($rootFull, [StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path $file -PathType Leaf)) {
    Send-Response $ctx 404 ([Text.Encoding]::UTF8.GetBytes('Non trovato')) 'text/plain'; return
  }
  $ext = [IO.Path]::GetExtension($file).ToLower()
  $type = if ($Mime.ContainsKey($ext)) { $Mime[$ext] } else { 'application/octet-stream' }
  Send-Response $ctx 200 ([IO.File]::ReadAllBytes($file)) $type
}

$prefix = "http://localhost:$Port/"

function Open-Window {
  $edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") |
    Where-Object { Test-Path $_ } | Select-Object -First 1
  if ($edge) { Start-Process $edge "--app=$prefix" } else { Start-Process $prefix }
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add($prefix)
try { $listener.Start() } catch {
  # Se la dashboard e' gia' in esecuzione (es. avvio automatico) apri solo la finestra
  try {
    Invoke-WebRequest "$($prefix)api/stats" -UseBasicParsing -TimeoutSec 5 | Out-Null
    if (-not $NoBrowser) { Open-Window }
    exit 0
  } catch {
    Write-Host "Impossibile avviare il server su $prefix (porta occupata?). Dettagli: $_" -ForegroundColor Red
    Read-Host 'Premi Invio per chiudere'
    exit 1
  }
}

Write-Host "Dashboard attiva su $prefix  -  chiudi questa finestra o premi Ctrl+C per fermarla." -ForegroundColor Cyan
if (-not $NoBrowser) { Open-Window }

try {
  while ($listener.IsListening) {
    $task = $listener.GetContextAsync()
    while (-not $task.AsyncWaitHandle.WaitOne(250)) { }
    $ctx = $task.GetAwaiter().GetResult()
    try { Handle-Request $ctx }
    catch {
      try { Send-Response $ctx 500 ([Text.Encoding]::UTF8.GetBytes("Errore: $_")) 'text/plain' } catch { }
    }
  }
} finally {
  $listener.Stop()
  $listener.Close()
}
