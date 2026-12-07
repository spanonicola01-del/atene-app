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
    powershell -ExecutionPolicy Bypass -File server.ps1 -EnablePhone     # accesso dal telefono
    powershell -ExecutionPolicy Bypass -File server.ps1 -DisablePhone
    powershell -ExecutionPolicy Bypass -File server.ps1 -SetupTailscale  # accesso da fuori casa
    powershell -ExecutionPolicy Bypass -File server.ps1 -SetupRemoteDesktop  # Chrome Remote Desktop
    powershell -ExecutionPolicy Bypass -File server.ps1 -SetupWebcam     # webcam e microfono dal vivo
    powershell -ExecutionPolicy Bypass -File server.ps1 -DisableWebcam
#>
param(
  [int]$Port = 8765,
  [switch]$InstallStartup,
  [switch]$UninstallStartup,
  [switch]$NoBrowser,
  [switch]$SetupMail,
  [switch]$RemoveMail,
  [switch]$SetupCalendar,
  [switch]$RemoveCalendar,
  [switch]$EnablePhone,
  [switch]$DisablePhone,
  [switch]$SetupTailscale,
  [switch]$SetupRemoteDesktop,
  [switch]$SetupWebcam,
  [switch]$DisableWebcam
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
. (Join-Path $PSScriptRoot 'phone.ps1')
. (Join-Path $PSScriptRoot 'tailscale.ps1')
if ($SetupTailscale) { Set-TailscaleSetup $Port; return }
. (Join-Path $PSScriptRoot 'remote.ps1')
if ($SetupRemoteDesktop) { Set-RemoteDesktopSetup; return }
. (Join-Path $PSScriptRoot 'webcam.ps1')
if ($SetupWebcam) { Set-WebcamSetup; return }
if ($DisableWebcam) { Remove-WebcamConfig; return }
if ($EnablePhone) { Enable-PhoneAccess $Port; return }
if ($DisablePhone) { Disable-PhoneAccess $Port; return }
$script:Phone = Get-PhoneConfig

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

function Send-Json($ctx, $obj) {
  $json = if ($obj -is [string]) { $obj } else { $obj | ConvertTo-Json -Depth 5 -Compress }
  Send-Response $ctx 200 ([Text.Encoding]::UTF8.GetBytes($json)) $Mime['.json']
}

$DeniedPage = [Text.Encoding]::UTF8.GetBytes(@'
<!DOCTYPE html><html lang="it"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Dashboard Windows</title><body style="font-family:system-ui;padding:24px;max-width:420px;margin:auto">
<h2>Accesso non autorizzato</h2><p>Sul PC apri la dashboard, premi il pulsante del telefono e inquadra il QR code con la fotocamera.</p></body></html>
'@)

function Handle-Request($ctx) {
  $req = $ctx.Request
  $local = Test-FromThisPC $req
  $path = [Uri]::UnescapeDataString($req.Url.AbsolutePath)

  # Telefono: il codice nel QR (?k=...) viene scambiato con un cookie, poi si torna alla pagina pulita
  if (-not $local -and $script:Phone -and $req.QueryString['k']) {
    if (Test-SameSecret $req.QueryString['k'] $script:Phone.token) {
      $ctx.Response.Headers.Add('Set-Cookie', "dash_token=$($script:Phone.token); Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax")
      $ctx.Response.Redirect('/'); $ctx.Response.Close(); return
    }
  }
  # Stream webcam: autorizzato dalla chiave casuale della sessione in corso (nel percorso)
  if ($path -match '^/webcam/([0-9a-f]{32})/([A-Za-z0-9.]+)$') {
    $f = Get-WebcamFile $Matches[1] $Matches[2]
    if (-not $f) { Send-Response $ctx 404 ([Text.Encoding]::UTF8.GetBytes('Non trovato')) 'text/plain'; return }
    $type = if ($f.EndsWith('.m3u8')) { 'application/vnd.apple.mpegurl' } else { 'video/mp2t' }
    Send-Response $ctx 200 ([IO.File]::ReadAllBytes($f)) $type; return
  }
  # Solo il PC stesso (via localhost) o un telefono con il codice giusto; tutto il resto e' bloccato
  if (-not $local -and -not (Test-PhoneToken $req $script:Phone)) {
    Send-Response $ctx 401 $DeniedPage 'text/html; charset=utf-8'; return
  }
  # Le richieste di scrittura devono provenire dalla dashboard stessa
  $origin = $req.Headers['Origin']
  if ($req.HttpMethod -ne 'GET' -and $origin -and $origin -ne "http://$($req.Url.Authority)") {
    Send-Response $ctx 403 ([Text.Encoding]::UTF8.GetBytes('Vietato')) 'text/plain'; return
  }

  if ($req.HttpMethod -eq 'PUT' -and $path -match '^/api/state/([a-z]+)$') {
    $key = $Matches[1]
    if ($req.ContentLength64 -gt 1MB) { Send-Response $ctx 413 ([Text.Encoding]::UTF8.GetBytes('Troppo grande')) 'text/plain'; return }
    $body = (New-Object IO.StreamReader($req.InputStream, [Text.Encoding]::UTF8)).ReadToEnd()
    try { Set-StateKey $key $body; Send-Json $ctx '{"ok":true}' }
    catch { Send-Response $ctx 400 ([Text.Encoding]::UTF8.GetBytes("$_")) 'text/plain' }
    return
  }
  if ($req.HttpMethod -eq 'POST' -and $path -eq '/api/webcam/start' -and (Get-WebcamConfig)) {
    $who = if ($local) { 'questo PC' } else { "telefono ($($req.RemoteEndPoint.Address))" }
    Start-Webcam (Get-WebcamConfig) ([string]$req.QueryString['q']) $who
    Send-Json $ctx (Get-WebcamStatus (Get-WebcamConfig)); return
  }
  if ($req.HttpMethod -eq 'POST' -and $path -eq '/api/webcam/stop') {
    Stop-Webcam; Send-Json $ctx (Get-WebcamStatus (Get-WebcamConfig)); return
  }
  if ($req.HttpMethod -ne 'GET') {
    Send-Response $ctx 405 ([Text.Encoding]::UTF8.GetBytes('Metodo non consentito')) 'text/plain'; return
  }

  if ($path -eq '/api/webcam') {
    $wc = Get-WebcamConfig
    if (-not $wc -or ((Test-WebcamRunning) -and ((Get-Date) - $script:Cam.started).TotalSeconds -gt $script:CamMaxSec + 5)) { Stop-Webcam }
    Send-Json $ctx (Get-WebcamStatus $wc); return
  }
  if ($path -eq '/api/remote') { Send-Json $ctx (Get-RemoteDesktopInfo $local); return }
  if ($path -eq '/api/state') { Send-Json $ctx (Get-StateJson); return }
  if ($path -eq '/api/phone') {
    if (-not $local) { Send-Json $ctx '{"remote":true}'; return }
    Send-Json $ctx (Get-PhoneInfo $script:Phone $Port); return
  }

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
# Con l'accesso dal telefono attivo si ascolta anche sulla rete locale
$listenOn = if ($script:Phone) { "http://+:$Port/" } else { $prefix }

function Open-Window {
  $edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") |
    Where-Object { Test-Path $_ } | Select-Object -First 1
  if ($edge) { Start-Process $edge "--app=$prefix" } else { Start-Process $prefix }
}

function New-Listener([string]$on) {
  $l = New-Object System.Net.HttpListener
  $l.Prefixes.Add($on)
  # Un tentativo fallito va chiuso, altrimenti blocca il tentativo successivo
  try { $l.Start() } catch { try { $l.Close() } catch { }; throw }
  return $l
}

# Se esiste il permesso di rete per la porta, Windows concede solo "+" (non "localhost")
$aclText = (netsh http show urlacl url=http://+:$Port/ 2>$null) -join "`n"
if ($aclText -match [regex]::Escape("+:$Port/")) { $listenOn = "http://+:$Port/" }

Write-Host 'Dashboard Windows - versione 2026.12.07-e' -ForegroundColor DarkGray
$listener = $null
$startErr = $null
try { $listener = New-Listener $listenOn } catch { $startErr = $_.Exception.Message }

if (-not $listener) {
  # Windows concede la porta in un solo modo: se esiste il permesso di rete, "localhost" viene
  # negato e serve "+"; senza permesso e' il contrario. Si prova quindi l'altro modo.
  $other = if ($listenOn -eq $prefix) { "http://+:$Port/" } else { $prefix }
  try { $listener = New-Listener $other; $startErr = $null } catch { }
}
if ($listener) {
  $onNet = $listener.Prefixes -contains "http://+:$Port/"
  if ($onNet -and -not $script:Phone) {
    Write-Host "Nota: il permesso di rete e' registrato ma manca la chiave del telefono: esegui Telefono-Attiva per completare." -ForegroundColor Yellow
  }
  if (-not $onNet -and $script:Phone) {
    Write-Host "Accesso dal telefono NON disponibile: Windows non permette l'ascolto in rete. Esegui Telefono-Attiva." -ForegroundColor Yellow
    $script:PhoneOff = $true
  }
}

if (-not $listener) {
  # Se la dashboard e' gia' in esecuzione (es. avvio automatico) apri solo la finestra
  try {
    Invoke-WebRequest "$($prefix)api/stats" -UseBasicParsing -TimeoutSec 5 | Out-Null
    if (-not $NoBrowser) { Open-Window }
    exit 0
  } catch {
    Write-Host "Impossibile avviare il server sulla porta $Port." -ForegroundColor Red
    Write-Host "Motivo: $startErr" -ForegroundColor Red
    Read-Host 'Premi Invio per chiudere'
    exit 1
  }
}

Write-Host "Dashboard attiva su $prefix  -  chiudi questa finestra o premi Ctrl+C per fermarla." -ForegroundColor Cyan
if ($script:Phone -and -not $script:PhoneOff) { Write-Host 'Accesso dal telefono attivo (Wi-Fi di casa e Tailscale).' -ForegroundColor Cyan }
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
  Stop-Webcam
  $listener.Stop()
  $listener.Close()
}
