<#
  Dashboard Windows - modulo Calendario (feed iCal privati, sola lettura)
  Caricato da server.ps1. Scarica i feed .ics (es. "Indirizzo segreto in
  formato iCal" di Google Calendar) e li passa alla pagina, che li interpreta.
  Gli indirizzi segreti sono cifrati con Windows DPAPI e non vanno al browser.
#>

$script:CalCfgPath = Join-Path (Join-Path $env:APPDATA 'DashboardWindows') 'calendar.json'
$script:CalCache = $null
$script:CalCacheTime = [datetime]::MinValue
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

function Get-CalendarConfig {
  if (-not (Test-Path $script:CalCfgPath)) { return @() }
  # ForEach-Object srotola l'array (in PowerShell 5.1 ConvertFrom-Json non lo fa)
  @((Get-Content $script:CalCfgPath -Raw | ConvertFrom-Json) | ForEach-Object { $_ })
}

function Unprotect-Text([string]$enc) {
  $sec = $enc | ConvertTo-SecureString
  [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
}

function Get-IcsText([string]$url) {
  $wc = New-Object Net.WebClient
  $wc.Encoding = [Text.Encoding]::UTF8
  $wc.Headers.Add('User-Agent', 'DashboardWindows/1.0')
  try { $wc.DownloadString($url) } finally { $wc.Dispose() }
}

# ---------- API per la dashboard (cache 5 minuti) ----------
function Get-CalendarData {
  $cfg = Get-CalendarConfig
  if (-not $cfg.Count) { return [ordered]@{ configured = $false } }
  if ($script:CalCache -and ((Get-Date) - $script:CalCacheTime).TotalMinutes -lt 5) { return $script:CalCache }
  $cals = foreach ($c in $cfg) {
    $item = [ordered]@{ name = $c.name; color = $c.color; ics = $null; error = $null }
    try { $item.ics = Get-IcsText (Unprotect-Text $c.url) } catch { $item.error = "$($_.Exception.Message)" }
    $item
  }
  $script:CalCache = [ordered]@{ configured = $true; checked = (Get-Date).ToString('o'); calendars = @($cals) }
  $script:CalCacheTime = Get-Date
  return $script:CalCache
}

# ---------- Configurazione guidata ----------
function Set-CalendarConfig {
  Write-Host "`n=== Configurazione Google Calendar ===" -ForegroundColor Cyan
  Write-Host 'Per ogni calendario da mostrare:'
  Write-Host '  1) Apri https://calendar.google.com dal computer'
  Write-Host '  2) Impostazioni (ingranaggio) > nel menu a sinistra clicca il calendario'
  Write-Host '  3) Sezione "Integra calendario" > copia "Indirizzo segreto in formato iCal"'
  Write-Host '     (termina con .ics - NON condividerlo con nessuno)'
  Write-Host ''
  $list = [Collections.ArrayList]@(Get-CalendarConfig)
  if ($list.Count) { Write-Host "Calendari gia' collegati: $(($list | ForEach-Object { $_.name }) -join ', ')" }
  $colors = @('1', '2', '3', '4', '5', '6', '7', '8')
  do {
    $url = (Read-Host 'Incolla l''indirizzo iCal (Invio vuoto per finire)').Trim()
    if (-not $url) { break }
    if ($url -notmatch '^https://\S+$') {
      if ($url -match '^webcal://(\S+)$') { $url = 'https://' + $Matches[1] }
      else { Write-Host 'Indirizzo non valido: deve iniziare con https://' -ForegroundColor Red; continue }
    }
    if ($url -match '/public/basic\.ics') {
      Write-Host 'Questo e'' l''indirizzo PUBBLICO. Serve l''"Indirizzo segreto in formato iCal" (contiene "private-"),' -ForegroundColor Yellow
      Write-Host 'l''ultima voce della sezione "Integra calendario".' -ForegroundColor Yellow
      continue
    }
    Write-Host 'Verifico...'
    try {
      $ics = Get-IcsText $url
      if ($ics -notmatch 'BEGIN:VCALENDAR') { throw 'il file scaricato non e'' un calendario iCal' }
      $suggest = if ($ics -match '(?m)^X-WR-CALNAME:(.+)$') { $Matches[1].Trim() } else { 'Calendario' }
      $name = (Read-Host "Nome da mostrare [$suggest]").Trim()
      if (-not $name) { $name = $suggest }
      $sec = ConvertTo-SecureString $url -AsPlainText -Force
      [void]$list.Add([pscustomobject]@{ name = $name; color = $colors[$list.Count % 8]; url = ($sec | ConvertFrom-SecureString) })
      $n = ([regex]::Matches($ics, 'BEGIN:VEVENT')).Count
      Write-Host "OK: '$name' aggiunto ($n eventi)." -ForegroundColor Green
    } catch {
      Write-Host "Impossibile leggere il calendario: $_" -ForegroundColor Red
    }
  } while ($true)
  if ($list.Count) {
    New-Item -ItemType Directory -Force (Split-Path $script:CalCfgPath) | Out-Null
    ConvertTo-Json @($list) | Set-Content $script:CalCfgPath -Encoding UTF8
    Write-Host "Salvato. Calendari collegati: $($list.Count). Riavvia la dashboard." -ForegroundColor Green
  }
}

function Remove-CalendarConfig {
  if (Test-Path $script:CalCfgPath) { Remove-Item $script:CalCfgPath; Write-Host 'Calendari scollegati.' -ForegroundColor Yellow }
  else { Write-Host 'Nessun calendario collegato.' }
}
