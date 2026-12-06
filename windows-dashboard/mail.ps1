<#
  Dashboard Windows - modulo Posta (IMAP, sola lettura)
  Caricato da server.ps1. Legge la casella in modalita' sola lettura
  (EXAMINE + BODY.PEEK): non segna mai le mail come lette.
  La password e' cifrata con Windows DPAPI: solo il tuo utente Windows,
  su questo PC, puo' decifrarla. Non viene mai inviata al browser.
#>

$script:MailDir = Join-Path $env:APPDATA 'DashboardWindows'
$script:MailCfgPath = Join-Path $script:MailDir 'mail.json'
$script:MailCache = $null
$script:MailCacheTime = [datetime]::MinValue

$script:Providers = @{
  'gmail.com'      = @{ host = 'imap.gmail.com';        web = 'https://mail.google.com/mail/u/0/#inbox' }
  'googlemail.com' = @{ host = 'imap.gmail.com';        web = 'https://mail.google.com/mail/u/0/#inbox' }
  'libero.it'      = @{ host = 'imapmail.libero.it';    web = 'https://mail1.libero.it/' }
  'virgilio.it'    = @{ host = 'in.virgilio.it';        web = 'https://mail.virgilio.it/' }
  'yahoo.com'      = @{ host = 'imap.mail.yahoo.com';   web = 'https://mail.yahoo.com/' }
  'yahoo.it'       = @{ host = 'imap.mail.yahoo.com';   web = 'https://mail.yahoo.com/' }
  'icloud.com'     = @{ host = 'imap.mail.me.com';      web = 'https://www.icloud.com/mail' }
  'aruba.it'       = @{ host = 'imaps.aruba.it';        web = 'https://webmail.aruba.it/' }
}

function Get-MailConfig {
  if (-not (Test-Path $script:MailCfgPath)) { return $null }
  Get-Content $script:MailCfgPath -Raw | ConvertFrom-Json
}

# ---------- Decodifica intestazioni MIME (=?utf-8?B?...?= / =?utf-8?Q?...?=) ----------
function ConvertFrom-MimeHeader([string]$s) {
  if (-not $s) { return '' }
  $s = $s -replace '\?=\s+=\?', '?==?'   # spazi tra parole codificate adiacenti
  [regex]::Replace($s, '=\?([^?]+)\?([BbQq])\?([^?]*)\?=', {
    param($m)
    try {
      $enc = [Text.Encoding]::GetEncoding($m.Groups[1].Value)
      if ($m.Groups[2].Value -in 'B', 'b') { return $enc.GetString([Convert]::FromBase64String($m.Groups[3].Value)) }
      $q = $m.Groups[3].Value -replace '_', ' '
      $bytes = New-Object System.Collections.Generic.List[byte]
      for ($i = 0; $i -lt $q.Length; $i++) {
        if ($q[$i] -eq '=' -and $i + 2 -lt $q.Length) { $bytes.Add([Convert]::ToByte($q.Substring($i + 1, 2), 16)); $i += 2 }
        else { $bytes.Add([byte][char]$q[$i]) }
      }
      return $enc.GetString($bytes.ToArray())
    } catch { return $m.Value }
  })
}

# ---------- Client IMAP minimale su TLS ----------
function Invoke-Imap($cfg, [string]$password, [int]$count = 12) {
  $tcp = New-Object Net.Sockets.TcpClient
  $tcp.ReceiveTimeout = 15000; $tcp.SendTimeout = 15000
  $tcp.Connect($cfg.host, [int]$cfg.port)
  $ssl = New-Object Net.Security.SslStream($tcp.GetStream(), $false)
  $ssl.AuthenticateAsClient($cfg.host)
  $reader = New-Object IO.StreamReader($ssl, [Text.Encoding]::UTF8)
  $writer = New-Object IO.StreamWriter($ssl, (New-Object Text.UTF8Encoding($false)))
  $writer.NewLine = "`r`n"; $writer.AutoFlush = $true
  $script:imapTag = 0

  function Send-Cmd([string]$cmd) {
    $script:imapTag++
    $tag = 'A' + $script:imapTag
    $writer.WriteLine("$tag $cmd")
    $lines = New-Object System.Collections.Generic.List[string]
    while ($true) {
      $line = $reader.ReadLine()
      if ($null -eq $line) { throw 'Connessione chiusa dal server' }
      if ($line.StartsWith("$tag ")) {
        if ($line -notmatch "^$tag OK") { throw ($line -replace "^$tag ", '') }
        return $lines
      }
      $lines.Add($line)
    }
  }

  try {
    [void]$reader.ReadLine()   # saluto del server
    $u = $cfg.user -replace '(["\\])', '\$1'
    $p = $password -replace '(["\\])', '\$1'
    try { [void](Send-Cmd "LOGIN `"$u`" `"$p`"") } catch { throw "Accesso rifiutato: controlla indirizzo e password per app ($_)" }

    $status = Send-Cmd 'STATUS INBOX (UNSEEN MESSAGES)'
    $unread = 0
    if (($status -join ' ') -match 'UNSEEN (\d+)') { $unread = [int]$Matches[1] }

    $sel = Send-Cmd 'EXAMINE INBOX'   # sola lettura
    $exists = 0
    foreach ($l in $sel) { if ($l -match '^\* (\d+) EXISTS') { $exists = [int]$Matches[1] } }

    $messages = @()
    if ($exists -gt 0) {
      $from = [math]::Max(1, $exists - $count + 1)
      $gm = if ($cfg.host -eq 'imap.gmail.com') { ' X-GM-THRID' } else { '' }
      $raw = Send-Cmd "FETCH ${from}:$exists (FLAGS$gm BODY.PEEK[HEADER.FIELDS (FROM SUBJECT DATE)])"
      $cur = $null; $lastKey = $null
      foreach ($l in $raw) {
        if ($l -match '^\* (\d+) FETCH') {
          if ($cur) { $messages += $cur }
          $seqNo = [int]$Matches[1]
          $cur = [ordered]@{ seq = $seqNo; from = ''; subject = ''; date = ''; unread = ($l -notmatch '\\Seen'); thread = $null }
          if ($l -match 'X-GM-THRID (\d+)') { $cur.thread = '{0:x}' -f [UInt64]$Matches[1] }
          $lastKey = $null; continue
        }
        if (-not $cur) { continue }
        if ($l -match '^\s*[^:]*FLAGS \(([^)]*)\)') { $cur.unread = ($Matches[1] -notmatch '\\Seen') }
        if ($l -match '^(From|Subject|Date):\s*(.*)$') { $lastKey = $Matches[1].ToLower(); $cur[$lastKey] = $Matches[2] }
        elseif ($l -match '^\s+\S' -and $lastKey) { $cur[$lastKey] += ' ' + $l.Trim() }
        else { $lastKey = $null }
      }
      if ($cur) { $messages += $cur }
    }
    try { [void](Send-Cmd 'LOGOUT') } catch { }

    $out = foreach ($m in ($messages | Sort-Object { $_.seq } -Descending)) {
      $fromTxt = ConvertFrom-MimeHeader $m.from
      $name = if ($fromTxt -match '^\s*"?([^"<]+?)"?\s*<([^>]+)>') { $Matches[1].Trim() } else { $fromTxt.Trim() }
      $addr = if ($fromTxt -match '<([^>]+)>') { $Matches[1] } else { $fromTxt.Trim() }
      $dt = $null
      try { $dt = [DateTimeOffset]::Parse(($m.date -replace '\s*\(.*\)\s*$', ''), [Globalization.CultureInfo]::InvariantCulture).ToString('o') } catch { }
      [ordered]@{
        from = $name; address = $addr
        subject = (ConvertFrom-MimeHeader $m.subject).Trim()
        date = $dt; unread = $m.unread
        link = if ($m.thread) { 'https://mail.google.com/mail/u/0/#inbox/' + $m.thread } else { $null }
      }
    }
    return [ordered]@{ unread = $unread; total = $exists; messages = @($out) }
  } finally {
    $reader.Dispose(); $writer.Dispose(); $ssl.Dispose(); $tcp.Close()
  }
}

# ---------- API per la dashboard (cache 60 s) ----------
function Get-MailData {
  $cfg = Get-MailConfig
  if (-not $cfg) { return [ordered]@{ configured = $false } }
  if ($script:MailCache -and ((Get-Date) - $script:MailCacheTime).TotalSeconds -lt 60) { return $script:MailCache }
  $base = [ordered]@{ configured = $true; account = $cfg.user; web = $cfg.web; checked = (Get-Date).ToString('o') }
  try {
    $sec = $cfg.password | ConvertTo-SecureString
    $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
    $data = Invoke-Imap $cfg $plain
    foreach ($k in $data.Keys) { $base[$k] = $data[$k] }
  } catch {
    $base['error'] = "$_"
  }
  $script:MailCache = $base
  $script:MailCacheTime = Get-Date
  return $base
}

# ---------- Configurazione guidata ----------
function Set-MailConfig {
  Write-Host "`n=== Configurazione Posta ===" -ForegroundColor Cyan
  Write-Host 'Per Gmail serve una "password per le app" (non la password normale):'
  Write-Host '  1) Attiva la verifica in due passaggi sul tuo account Google'
  Write-Host '  2) Vai su https://myaccount.google.com/apppasswords e creane una'
  Write-Host ''
  $user = (Read-Host 'Indirizzo email').Trim()
  if ($user -notmatch '^[^@\s]+@([^@\s]+\.[^@\s]+)$') { Write-Host 'Indirizzo non valido.' -ForegroundColor Red; return }
  $domain = $Matches[1].ToLower()
  $prov = $script:Providers[$domain]
  $imapHost = if ($prov) { $prov.host } else { (Read-Host "Server IMAP (es. imap.$domain)").Trim() }
  $web = if ($prov) { $prov.web } else { '' }
  $sec = Read-Host 'Password per le app' -AsSecureString
  $cfg = [pscustomobject]@{ user = $user; host = $imapHost; port = 993; web = $web; password = ($sec | ConvertFrom-SecureString) }

  Write-Host 'Verifico la connessione...'
  try {
    $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
    $r = Invoke-Imap $cfg $plain 1
    New-Item -ItemType Directory -Force $script:MailDir | Out-Null
    $cfg | ConvertTo-Json | Set-Content $script:MailCfgPath -Encoding UTF8
    Write-Host "OK! $($r.unread) mail non lette. Configurazione salvata." -ForegroundColor Green
  } catch {
    Write-Host "Connessione non riuscita: $_" -ForegroundColor Red
  }
}

function Remove-MailConfig {
  if (Test-Path $script:MailCfgPath) { Remove-Item $script:MailCfgPath; Write-Host 'Account di posta rimosso.' -ForegroundColor Yellow }
  else { Write-Host 'Nessun account configurato.' }
}
