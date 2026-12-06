<#
  Dashboard Windows - accesso da fuori casa con Tailscale
  Caricato da server.ps1. Tailscale crea una rete privata e cifrata (WireGuard)
  tra i TUOI dispositivi: il telefono raggiunge il PC da ovunque, senza aprire
  porte sul router. La dashboard accetta da Tailscale solo telefoni con la chiave.
#>

$script:TsExe = Join-Path $env:ProgramFiles 'Tailscale\tailscale.exe'

function Test-TailscaleIP([string]$ip) {
  if ($ip -notmatch '^100\.(\d+)\.') { return $false }
  $b = [int]$Matches[1]
  return $b -ge 64 -and $b -le 127   # 100.64.0.0/10
}

function Get-TailscaleInfo($cfg, [int]$Port) {
  $info = [ordered]@{ installed = (Test-Path $script:TsExe); running = $false; ip = $null; name = $null; url = $null }
  if ($info.installed) {
    try {
      $st = (& $script:TsExe status --json 2>$null) -join "`n" | ConvertFrom-Json
      $info.running = ($st.BackendState -eq 'Running')
      $info.ip = @($st.Self.TailscaleIPs | Where-Object { Test-TailscaleIP $_ })[0]
      $info.name = ($st.Self.DNSName -replace '\.$', '')
    } catch { }
  }
  if (-not $info.ip) {
    # Ripiego: cerca un indirizzo Tailscale tra quelli del PC
    $info.ip = @(Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
      Where-Object { Test-TailscaleIP $_.IPAddress } | ForEach-Object { $_.IPAddress })[0]
    if ($info.ip) { $info.running = $true }
  }
  if ($cfg -and $info.running -and $info.ip) { $info.url = "http://$($info.ip):$Port/?k=$($cfg.token)" }
  return $info
}

function Set-TailscaleSetup([int]$Port) {
  Write-Host "`n=== Dashboard fuori casa con Tailscale ===" -ForegroundColor Cyan

  # 1) Installazione
  if (-not (Test-Path $script:TsExe)) {
    $winget = Get-Command winget -ErrorAction SilentlyContinue
    if ($winget) {
      Write-Host 'Installo Tailscale (programma gratuito, sito ufficiale tailscale.com)...'
      & winget install --id Tailscale.Tailscale -e --accept-source-agreements --accept-package-agreements
    }
    if (-not (Test-Path $script:TsExe)) {
      Write-Host 'Installa Tailscale dalla pagina che si apre, poi esegui di nuovo questo file.' -ForegroundColor Yellow
      Start-Process 'https://tailscale.com/download/windows'
      return
    }
  }
  Write-Host 'Tailscale e'' installato.' -ForegroundColor Green

  # 2) Accesso all'account (si apre il browser se serve)
  $ts = Get-TailscaleInfo $null $Port
  if (-not $ts.running) {
    Write-Host 'Accedi a Tailscale nel browser (puoi usare il tuo account Google).'
    Write-Host 'Se qui sotto compare un link, aprilo con Ctrl+clic.'
    & $script:TsExe up
    $ts = Get-TailscaleInfo $null $Port
  }
  if (-not $ts.running) {
    Write-Host 'Tailscale non risulta connesso. Aprilo dall''icona vicino all''orologio, accedi e riesegui questo file.' -ForegroundColor Red
    return
  }
  Write-Host "PC collegato a Tailscale: $($ts.name) ($($ts.ip))" -ForegroundColor Green

  # 3) Permessi di rete della dashboard (regole firewall, chiede l'amministratore)
  Enable-PhoneAccess $Port

  Write-Host ''
  Write-Host 'Ultimi passi sul TELEFONO:' -ForegroundColor Cyan
  Write-Host '  1) Installa l''app "Tailscale" (App Store / Play Store)'
  Write-Host '  2) Accedi con lo STESSO account usato sul PC e attiva la connessione'
  Write-Host '  3) Riavvia la dashboard sul PC, premi il pulsante del telefono e'
  Write-Host '     inquadra il QR code "Ovunque (Tailscale)"'
  Write-Host ''
  Write-Host 'Consigliato: su https://login.tailscale.com/admin/machines apri il menu (...) del PC'
  Write-Host 'e scegli "Disable key expiry", altrimenti dopo 6 mesi va rifatto l''accesso.'
}
