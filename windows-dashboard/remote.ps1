<#
  Dashboard Windows - Chrome Remote Desktop (controllo del PC dal telefono)
  Caricato da server.ps1. Installa il "servizio host" di Google e apre la pagina
  dove si da' un nome al PC e si sceglie il PIN. La dashboard mostra solo lo
  stato del servizio e un collegamento: non gestisce credenziali di Google.
#>

$script:CrdService = 'chromoting'
$script:CrdUrl = 'https://remotedesktop.google.com/access'

function Get-RemoteDesktopInfo([bool]$local) {
  $svc = Get-Service -Name $script:CrdService -ErrorAction SilentlyContinue
  [ordered]@{
    installed = [bool]$svc
    running   = [bool]($svc -and $svc.Status -eq 'Running')
    local     = $local
    url       = $script:CrdUrl
  }
}

function Set-RemoteDesktopSetup {
  Write-Host "`n=== Chrome Remote Desktop ===" -ForegroundColor Cyan
  Write-Host 'Permette di vedere lo schermo del PC e usarlo dal telefono (gratuito, di Google).'
  if (-not (Get-Service -Name $script:CrdService -ErrorAction SilentlyContinue)) {
    $winget = Get-Command winget -ErrorAction SilentlyContinue
    if ($winget) {
      Write-Host 'Installo il servizio "Chrome Remote Desktop Host" (Windows chiedera'' il permesso)...'
      & winget install --id Google.ChromeRemoteDesktopHost -e --accept-source-agreements --accept-package-agreements
    }
  }
  if (Get-Service -Name $script:CrdService -ErrorAction SilentlyContinue) {
    Write-Host 'Servizio installato.' -ForegroundColor Green
  } else {
    Write-Host 'Installazione automatica non riuscita: la pagina che si apre ti fara'' scaricare il programma.' -ForegroundColor Yellow
  }
  Write-Host ''
  Write-Host 'Nella pagina che si apre (accedi con il tuo account Google):' -ForegroundColor Cyan
  Write-Host '  1) "Configura l''accesso remoto" > Attiva'
  Write-Host '  2) Scegli un nome per il PC e un PIN di almeno 6 cifre (non usare date o 123456)'
  Write-Host '  3) Sul telefono installa l''app "Chrome Remote Desktop" (o usa il browser),'
  Write-Host '     accedi con lo stesso account Google, tocca il PC e inserisci il PIN.'
  Start-Process $script:CrdUrl
}
