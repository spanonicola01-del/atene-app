<#
  Dashboard Windows - Webcam e microfono dal vivo (HLS tramite ffmpeg)
  Caricato da server.ps1. Funzione SPENTA finche' non si esegue Webcam-Configura.bat.
  Regole di trasparenza (volute, non disattivabili):
    - la ripresa parte solo su richiesta e si ferma da sola dopo 5 minuti;
    - la lucina della webcam e l'icona del microfono di Windows restano visibili;
    - sul PC compare una notifica "Webcam e microfono in uso da remoto";
    - Webcam-Disattiva.bat spegne la funzione del tutto.
#>

$script:CamCfgPath = Join-Path (Join-Path $env:APPDATA 'DashboardWindows') 'webcam.json'
$script:CamDir = Join-Path $env:TEMP 'DashboardWindows-webcam'
$script:CamMaxSec = 300
$script:Cam = @{ proc = $null; key = $null; started = $null; by = $null }

function Get-WebcamConfig { if (Test-Path $script:CamCfgPath) { Get-Content $script:CamCfgPath -Raw | ConvertFrom-Json } else { $null } }

function Find-Ffmpeg {
  $c = Get-Command ffmpeg -ErrorAction SilentlyContinue
  if ($c) { return $c.Source }
  $link = Join-Path $env:LOCALAPPDATA 'Microsoft\WinGet\Links\ffmpeg.exe'
  if (Test-Path $link) { return $link }
  $pkg = Get-ChildItem (Join-Path $env:LOCALAPPDATA 'Microsoft\WinGet\Packages') -Filter ffmpeg.exe -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($pkg) { return $pkg.FullName }
  return $null
}

# Elenco dispositivi DirectShow: @{ video = @(...); audio = @(...) }
function Get-CaptureDevices([string]$ffmpeg) {
  # ffmpeg scrive l'elenco su stderr: con 'Stop' PowerShell 5.1 lo tratterebbe come errore
  $oldPref = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  try { $out = & $ffmpeg -hide_banner -list_devices true -f dshow -i dummy 2>&1 | ForEach-Object { "$_" } }
  finally { $ErrorActionPreference = $oldPref }
  $dev = @{ video = @(); audio = @() }
  $section = $null
  foreach ($l in $out) {
    if ($l -match 'DirectShow video devices') { $section = 'video'; continue }
    if ($l -match 'DirectShow audio devices') { $section = 'audio'; continue }
    if ($l -match 'Alternative name') { continue }
    if ($l -match '"([^"]+)"\s*\((video|audio)\)') { $dev[$Matches[2]] += $Matches[1]; continue }
    if ($section -and $l -match '\]\s+"([^"]+)"\s*$') { $dev[$section] += $Matches[1] }
  }
  return $dev
}

function Select-FromList([string]$title, [string[]]$items) {
  if ($items.Count -eq 0) { return $null }
  if ($items.Count -eq 1) { Write-Host "$title`: $($items[0])"; return $items[0] }
  Write-Host "$title`:"
  for ($i = 0; $i -lt $items.Count; $i++) { Write-Host "  $($i + 1)) $($items[$i])" }
  $n = [int](Read-Host "Numero [1-$($items.Count)]")
  if ($n -lt 1 -or $n -gt $items.Count) { $n = 1 }
  return $items[$n - 1]
}

# Luminosita' media (0-255) dei fotogrammi letti con certe opzioni; -1 se la lettura fallisce
function Measure-CamBrightness([string]$ffmpeg, [string]$video, [string[]]$opts) {
  $ffa = @('-hide_banner', '-f', 'dshow', '-rtbufsize', '100M') + $opts +
    @('-i', "video=$video", '-t', '4', '-vf', 'signalstats,metadata=print:key=lavfi.signalstats.YAVG', '-f', 'null', '-')
  $oldPref = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  try { $out = & $ffmpeg @ffa 2>&1 | ForEach-Object { "$_" } } finally { $ErrorActionPreference = $oldPref }
  $vals = @($out | ForEach-Object { if ($_ -match 'YAVG=([\d.]+)') { [double]$Matches[1] } })
  if ($vals.Count -eq 0) { return -1 }
  # i primi fotogrammi sono spesso scuri mentre la webcam si regola: conta solo la seconda meta'
  $tail = $vals[[int]($vals.Count / 2)..($vals.Count - 1)]
  return [math]::Round(($tail | Measure-Object -Average).Average, 1)
}

# Molte webcam danno immagine nera con il formato predefinito: prova i formati piu' comuni
function Find-CamFormat([string]$ffmpeg, [string]$video) {
  Write-Host 'Cerco il formato video giusto per la webcam (chiudi l''app Fotocamera e le videochiamate)...' -ForegroundColor Cyan
  $cands = @(
    @{ name = 'predefinito'; opts = @() },
    @{ name = 'MJPEG 1280x720'; opts = @('-vcodec', 'mjpeg', '-video_size', '1280x720') },
    @{ name = 'MJPEG 640x480'; opts = @('-vcodec', 'mjpeg', '-video_size', '640x480') },
    @{ name = 'YUY2 640x480'; opts = @('-pixel_format', 'yuyv422', '-video_size', '640x480') },
    @{ name = '1280x720'; opts = @('-video_size', '1280x720') }
  )
  $best = $null; $bestVal = -1
  foreach ($c in $cands) {
    $v = Measure-CamBrightness $ffmpeg $video $c.opts
    $txt = if ($v -lt 0) { 'non supportato' } elseif ($v -lt 20) { "immagine nera ($v)" } else { "OK ($v)" }
    Write-Host ("  - {0,-16} {1}" -f $c.name, $txt)
    if ($v -gt $bestVal) { $best = $c; $bestVal = $v }
    if ($v -ge 20) { break }
  }
  if ($bestVal -lt 20) {
    Write-Host 'Attenzione: tutti i formati danno immagine nera. Controlla che nessun''altra app usi la webcam e riprova.' -ForegroundColor Yellow
  } else { Write-Host "Formato scelto: $($best.name)" -ForegroundColor Green }
  return ($best.opts -join ' ')
}

function Set-WebcamSetup {
  Write-Host "`n=== Webcam e microfono dal vivo ===" -ForegroundColor Cyan
  Write-Host 'Potrai vedere e ascoltare dal telefono cio'' che riprende il PC.'
  Write-Host 'IMPORTANTE: avvisa chi vive in casa. Riprendere o ascoltare persone a loro insaputa' -ForegroundColor Yellow
  Write-Host 'e'' vietato dalla legge (art. 615-bis c.p.). Durante la ripresa la lucina resta accesa' -ForegroundColor Yellow
  Write-Host 'e sul PC compare un avviso.' -ForegroundColor Yellow
  if ((Read-Host 'Confermi di voler attivare la funzione? (s/n)') -notmatch '^[sS]') { return }

  $ff = Find-Ffmpeg
  if (-not $ff -and (Get-Command winget -ErrorAction SilentlyContinue)) {
    Write-Host 'Installo ffmpeg (programma gratuito per leggere webcam e microfono)...'
    & winget install --id Gyan.FFmpeg -e --accept-source-agreements --accept-package-agreements
    $ff = Find-Ffmpeg
  }
  if (-not $ff) { Write-Host 'ffmpeg non trovato. Installalo da https://www.gyan.dev/ffmpeg/builds/ e riprova.' -ForegroundColor Red; return }

  $dev = Get-CaptureDevices $ff
  $video = Select-FromList 'Webcam' $dev.video
  if (-not $video) {
    Write-Host 'Nessuna webcam trovata. Controlla: Impostazioni > Privacy e sicurezza > Fotocamera >' -ForegroundColor Red
    Write-Host '"Consenti alle app desktop di accedere alla fotocamera" deve essere attivo.' -ForegroundColor Red
    return
  }
  $audio = Select-FromList 'Microfono' $dev.audio
  if (-not $audio) { Write-Host 'Nessun microfono trovato: il video funzionera'' senza audio.' -ForegroundColor Yellow }

  $inopts = Find-CamFormat $ff $video

  New-Item -ItemType Directory -Force (Split-Path $script:CamCfgPath) | Out-Null
  [pscustomobject]@{ ffmpeg = $ff; video = $video; audio = $audio; inopts = $inopts } | ConvertTo-Json | Set-Content $script:CamCfgPath -Encoding UTF8
  Write-Host 'Webcam attivata. Riavvia la dashboard: trovi il riquadro "Webcam" nella scheda Sistema.' -ForegroundColor Green
}

function Remove-WebcamConfig {
  Stop-Webcam
  if (Test-Path $script:CamCfgPath) { Remove-Item $script:CamCfgPath; Write-Host 'Funzione webcam DISATTIVATA.' -ForegroundColor Yellow }
  else { Write-Host 'La funzione webcam non era attiva.' }
}

# Notifica visibile sul PC (toast di Windows)
function Show-PcNotice([string]$title, [string]$text) {
  try {
    [void][Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]
    $xml = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02)
    $t = $xml.GetElementsByTagName('text')
    [void]$t.Item(0).AppendChild($xml.CreateTextNode($title))
    [void]$t.Item(1).AppendChild($xml.CreateTextNode($text))
    $app = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe'
    [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($app).Show([Windows.UI.Notifications.ToastNotification]::new($xml))
  } catch { }
  Write-Host "[$((Get-Date).ToString('HH:mm'))] $title - $text" -ForegroundColor Magenta
}

function Test-WebcamRunning { [bool]($script:Cam.proc -and -not $script:Cam.proc.HasExited) }

function Get-WebcamStatus($cfg) {
  if (-not $cfg) { return [ordered]@{ enabled = $false } }
  $running = Test-WebcamRunning
  $playlist = Join-Path $script:CamDir 'live.m3u8'
  $ready = $running -and (Test-Path $playlist) -and ((Get-ChildItem $script:CamDir -Filter 'seg*.ts' -ErrorAction SilentlyContinue).Count -ge 2)
  [ordered]@{
    enabled = $true; audio = [bool]$cfg.audio; running = $running; ready = [bool]$ready
    remaining = if ($running) { [int][math]::Max(0, $script:CamMaxSec - ((Get-Date) - $script:Cam.started).TotalSeconds) } else { 0 }
    url = if ($running) { "/webcam/$($script:Cam.key)/live.m3u8" } else { $null }
    by = $script:Cam.by
  }
}

function Start-Webcam($cfg, [string]$quality, [string]$by) {
  if (Test-WebcamRunning) { return }
  Stop-Webcam
  New-Item -ItemType Directory -Force $script:CamDir | Out-Null
  Get-ChildItem $script:CamDir -ErrorAction SilentlyContinue | Remove-Item -Force -ErrorAction SilentlyContinue
  $bytes = New-Object byte[] 16
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  $script:Cam.key = -join ($bytes | ForEach-Object { $_.ToString('x2') })

  $h, $vb = if ($quality -eq 'alta') { 720, '1500k' } elseif ($quality -eq 'bassa') { 360, '400k' } else { 480, '800k' }
  $inArg = 'video="' + $cfg.video + '"'
  if ($cfg.audio) { $inArg += ':audio="' + $cfg.audio + '"' }
  $audioArgs = if ($cfg.audio) { '-c:a aac -b:a 64k -ac 1 -ar 44100' } else { '-an' }
  $seg = Join-Path $script:CamDir 'seg%05d.ts'
  $pl = Join-Path $script:CamDir 'live.m3u8'
  $ffArgs = "-hide_banner -loglevel error -f dshow -rtbufsize 100M $($cfg.inopts) -i $inArg -t $($script:CamMaxSec) " +
    "-vf `"scale=-2:$h,fps=15`" -c:v libx264 -preset veryfast -tune zerolatency -pix_fmt yuv420p -g 15 -b:v $vb -maxrate $vb -bufsize 2M " +
    "$audioArgs -f hls -hls_time 1 -hls_list_size 6 -hls_flags delete_segments+omit_endlist+temp_file " +
    "-hls_segment_filename `"$seg`" `"$pl`""
  $script:Cam.proc = Start-Process -FilePath $cfg.ffmpeg -ArgumentList $ffArgs -WindowStyle Hidden -PassThru
  $script:Cam.started = Get-Date
  $script:Cam.by = $by
  $what = if ($cfg.audio) { 'Webcam e microfono' } else { 'Webcam' }
  Show-PcNotice "$what in uso da remoto" "Ripresa avviata da $by. Si ferma da sola entro 5 minuti."
}

function Stop-Webcam {
  if (Test-WebcamRunning) {
    try { $script:Cam.proc.Kill() } catch { }
    Write-Host "[$((Get-Date).ToString('HH:mm'))] Ripresa webcam terminata" -ForegroundColor Magenta
  }
  $script:Cam.proc = $null; $script:Cam.key = $null; $script:Cam.by = $null
}

# File dello stream: solo con la chiave della sessione in corso e nomi attesi
function Get-WebcamFile([string]$key, [string]$name) {
  if (-not (Test-WebcamRunning) -or -not (Test-SameSecret $key $script:Cam.key)) { return $null }
  if ($name -notmatch '^(live\.m3u8|seg\d{5}\.ts)$') { return $null }
  $f = Join-Path $script:CamDir $name
  if (Test-Path $f -PathType Leaf) { return $f } else { return $null }
}
