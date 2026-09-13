$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$taskRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$taskTools = Join-Path $taskRoot '.tools'
New-Item -ItemType Directory -Path $taskTools -Force | Out-Null
$taskArchive = Join-Path $taskTools 'node-v24.21.0-win-x64.zip'
if (-not (Test-Path -LiteralPath $taskArchive)) {
    Invoke-WebRequest -Uri 'https://nodejs.org/dist/v24.21.0/node-v24.21.0-win-x64.zip' -OutFile $taskArchive
}
if ((Get-FileHash -LiteralPath $taskArchive -Algorithm SHA256).Hash.ToLowerInvariant() -ne '158f7685b44de51f6c0df1d153526cbcd3e1bc739a8dfc607721cef75de9e541') {
    throw 'Node archive checksum mismatch'
}
$taskNode = Join-Path $taskTools 'node-v24.21.0-win-x64'
if (-not (Test-Path -LiteralPath (Join-Path $taskNode 'node.exe'))) {
    Expand-Archive -LiteralPath $taskArchive -DestinationPath $taskTools
}
$env:PATH = $taskNode + ';' + $env:PATH
$env:npm_config_cache = Join-Path $taskTools 'npm-cache'
$env:npm_config_offline = 'false'
& (Join-Path $taskNode 'npm.cmd') install --prefix (Join-Path $taskTools 'manager') --no-package-lock --no-audit --no-fund pnpm@12.3.4
if ($LASTEXITCODE -ne 0) { throw 'Pinned pnpm installation failed' }
$env:PATH = (Join-Path $taskTools 'manager/node_modules/.bin') + ';' + $env:PATH
node --version
pnpm.cmd --version
Write-Output 'For the current shell, dot-source this script: . ./scripts/foundation/bootstrap-windows.ps1'
