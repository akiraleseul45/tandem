# Crée le raccourci « Tandem » sur le Bureau (sans droits administrateur).
# Il lance Electron sans fenêtre de console, avec l'icône de Tandem.
$racine = Split-Path -Parent $PSScriptRoot
$electron = Join-Path $racine 'node_modules\electron\dist\electron.exe'
if (-not (Test-Path $electron)) { Write-Error "Electron introuvable : lance d'abord « npm install » dans $racine"; exit 1 }
$bureau = [Environment]::GetFolderPath('Desktop')
$lien = Join-Path $bureau 'Tandem.lnk'
$sh = New-Object -ComObject WScript.Shell
$l = $sh.CreateShortcut($lien)
$l.TargetPath = $electron
$l.Arguments = '"' + $racine + '"'
$l.WorkingDirectory = $racine
$l.IconLocation = (Join-Path $racine 'assets\tandem.ico') + ',0'
$l.Description = 'Tandem : ton coéquipier IA en jeu, propulsé par Claude'
$l.Save()
Write-Output "Raccourci créé : $lien"
