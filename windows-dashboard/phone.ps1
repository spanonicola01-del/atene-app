<#
  Dashboard Windows - accesso dal telefono (stessa rete Wi-Fi) e dati condivisi
  Caricato da server.ps1.
  - Attivazione: permesso di ascolto sulla rete (URL ACL) + regola firewall
    solo per le reti PRIVATE. Richiede una volta i diritti di amministratore.
  - Il telefono entra solo con un codice segreto casuale (nel QR code), che
    viene poi ricordato in un cookie. Senza codice: accesso negato.
  - To-do, note, link e citta' del meteo sono salvati sul PC, cosi' PC e
    telefono vedono gli stessi dati.
#>

$script:DataDir = Join-Path $env:APPDATA 'DashboardWindows'
$script:PhoneCfgPath = Join-Path $script:DataDir 'phone.json'
$script:StateKeys = @('todos', 'notes', 'links', 'city')
$script:FwRule = 'Dashboard Windows (telefono)'
$script:FwRuleTs = 'Dashboard Windows (Tailscale)'

function Get-PhoneConfig {
  if (Test-Path $script:PhoneCfgPath) { Get-Content $script:PhoneCfgPath -Raw | ConvertFrom-Json } else { $null }
}

function Invoke-Elevated([string]$code) {
  $enc = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($code))
  $p = Start-Process powershell.exe -Verb RunAs -Wait -PassThru -ArgumentList "-NoProfile -ExecutionPolicy Bypass -EncodedCommand $enc"
  return $p.ExitCode
}

function Enable-PhoneAccess([int]$Port) {
  Write-Host "`n=== Accesso dal telefono ===" -ForegroundColor Cyan
  Write-Host 'Windows chiedera'' il permesso di amministratore (una sola volta).'
  $sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
  $log = Join-Path $env:TEMP 'DashboardWindows-attivazione.log'
  Remove-Item $log -ErrorAction SilentlyContinue
  # Ogni passaggio viene annotato nel log, cosi' si vede quale eventualmente non riesce
  $code = @"
`$log = '$log'
function Step(`$name, [scriptblock]`$sb) {
  try { & `$sb; Add-Content `$log "OK      `$name" }
  catch { Add-Content `$log "ERRORE  `$name : `$(`$_.Exception.Message)" }
}
netsh http delete urlacl url=http://+:$Port/ | Out-Null
`$out = netsh http add urlacl url=http://+:$Port/ "sddl=D:(A;;GX;;;$sid)"
if (`$LASTEXITCODE -eq 0) { Add-Content `$log 'OK      permesso di ascolto in rete' } else { Add-Content `$log "ERRORE  permesso di ascolto in rete : `$(`$out -join ' ')" }
Step 'regola firewall Wi-Fi di casa' {
  Get-NetFirewallRule -DisplayName '$($script:FwRule)' -ErrorAction SilentlyContinue | Remove-NetFirewallRule -ErrorAction SilentlyContinue
  New-NetFirewallRule -DisplayName '$($script:FwRule)' -Direction Inbound -Protocol TCP -LocalPort $Port -Action Allow -Profile Private -ErrorAction Stop | Out-Null
}
Step 'regola firewall Tailscale' {
  Get-NetFirewallRule -DisplayName '$($script:FwRuleTs)' -ErrorAction SilentlyContinue | Remove-NetFirewallRule -ErrorAction SilentlyContinue
  New-NetFirewallRule -DisplayName '$($script:FwRuleTs)' -Direction Inbound -Protocol TCP -LocalPort $Port -Action Allow -Profile Any -RemoteAddress @('100.64.0.0/10', 'fd7a:115c:a1e0::/48') -ErrorAction Stop | Out-Null
}
exit 0
"@
  try { [void](Invoke-Elevated $code) } catch { Write-Host 'Permesso di amministratore negato: nulla e'' stato modificato.' -ForegroundColor Red; return }
  if (Test-Path $log) {
    Get-Content $log | ForEach-Object { Write-Host "  $_" -ForegroundColor $(if ($_ -like 'OK*') { 'Green' } else { 'Red' }) }
  } else {
    Write-Host '  (nessun resoconto dalla parte amministratore)' -ForegroundColor Yellow
  }
  # Verifica che il permesso di ascolto sia stato davvero registrato
  $acl = (netsh http show urlacl url=http://+:$Port/) -join "`n"
  if ($acl -notmatch [regex]::Escape("+:$Port/")) {
    Write-Host 'Il permesso di ascolto in rete non risulta registrato. Dettagli:' -ForegroundColor Red
    Write-Host $acl
    return
  }

  # La chiave esistente viene mantenuta (i telefoni gia' collegati restano validi);
  # una nuova chiave si crea solo dopo Telefono-Disattiva.
  if (-not (Get-PhoneConfig)) {
    $bytes = New-Object byte[] 32
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $token = -join ($bytes | ForEach-Object { $_.ToString('x2') })
    New-Item -ItemType Directory -Force $script:DataDir | Out-Null
    [pscustomobject]@{ token = $token; port = $Port } | ConvertTo-Json | Set-Content $script:PhoneCfgPath -Encoding UTF8
  }
  Write-Host 'Accesso dal telefono ATTIVATO.' -ForegroundColor Green

  $pub = Get-NetConnectionProfile -ErrorAction SilentlyContinue | Where-Object { $_.NetworkCategory -eq 'Public' }
  if ($pub) {
    Write-Host "ATTENZIONE: la rete '$($pub[0].Name)' e' impostata come PUBBLICA e il telefono non potra' collegarsi." -ForegroundColor Yellow
    Write-Host 'Se e'' la rete di casa: Impostazioni > Rete e Internet > Wi-Fi/Ethernet > Tipo di profilo: Privato.' -ForegroundColor Yellow
  }
  Write-Host 'Riavvia la dashboard e premi il pulsante del telefono per vedere il QR code.'
}

function Disable-PhoneAccess([int]$Port) {
  $code = @"
netsh http delete urlacl url=http://+:$Port/ | Out-Null
Get-NetFirewallRule -DisplayName '$($script:FwRule)' -ErrorAction SilentlyContinue | Remove-NetFirewallRule
Get-NetFirewallRule -DisplayName '$($script:FwRuleTs)' -ErrorAction SilentlyContinue | Remove-NetFirewallRule
exit 0
"@
  try { [void](Invoke-Elevated $code) } catch { Write-Host 'Permesso di amministratore negato.' -ForegroundColor Red; return }
  if (Test-Path $script:PhoneCfgPath) { Remove-Item $script:PhoneCfgPath }
  Write-Host 'Accesso dal telefono DISATTIVATO (i telefoni gia'' collegati non entrano piu'').' -ForegroundColor Yellow
}

# Indirizzi IPv4 del PC sulla rete locale (interfacce con gateway, cioe' connesse)
function Get-LanAddresses {
  @(Get-NetIPConfiguration -ErrorAction SilentlyContinue |
    Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq 'Up' } |
    ForEach-Object { $_.IPv4Address.IPAddress } |
    Where-Object { $_ -and $_ -notlike '169.254.*' -and -not (Test-TailscaleIP $_) })
}

function Test-SameSecret([string]$a, [string]$b) {
  if (-not $a -or -not $b -or $a.Length -ne $b.Length) { return $false }
  $diff = 0
  for ($i = 0; $i -lt $a.Length; $i++) { $diff = $diff -bor ([int][char]$a[$i] -bxor [int][char]$b[$i]) }
  return $diff -eq 0
}

function Test-FromThisPC($req) { $req.IsLocal -and $req.Url.Host -eq 'localhost' }

function Test-PhoneToken($req, $cfg) {
  if (-not $cfg) { return $false }
  $c = $req.Cookies['dash_token']
  return [bool]($c -and (Test-SameSecret $c.Value $cfg.token))
}

function Get-PhoneInfo($cfg, [int]$Port) {
  if (-not $cfg) { return [ordered]@{ enabled = $false } }
  $pub = @(Get-NetConnectionProfile -ErrorAction SilentlyContinue | Where-Object { $_.NetworkCategory -eq 'Public' } | ForEach-Object { $_.Name })
  [ordered]@{
    enabled = $true
    urls = @(Get-LanAddresses | ForEach-Object { "http://${_}:$Port/?k=$($cfg.token)" })
    publicNetworks = $pub
    tailscale = Get-TailscaleInfo $cfg $Port
  }
}

# ---------- Dati condivisi PC/telefono (un file JSON per chiave) ----------
function Get-StateJson {
  $parts = foreach ($k in $script:StateKeys) {
    $f = Join-Path $script:DataDir "state-$k.json"
    if (Test-Path $f) { '"' + $k + '":' + [IO.File]::ReadAllText($f, [Text.Encoding]::UTF8) }
  }
  '{' + ($parts -join ',') + '}'
}

function Set-StateKey([string]$key, [string]$json) {
  if ($script:StateKeys -notcontains $key) { throw 'Chiave non valida' }
  if ($json.Length -gt 1MB) { throw 'Dati troppo grandi' }
  try { [void]($json | ConvertFrom-Json) } catch { throw 'JSON non valido' }
  New-Item -ItemType Directory -Force $script:DataDir | Out-Null
  $f = Join-Path $script:DataDir "state-$key.json"
  [IO.File]::WriteAllText("$f.tmp", $json, (New-Object Text.UTF8Encoding($false)))
  Move-Item "$f.tmp" $f -Force
}
