# Sends the committed code and .env to the VM, then builds and starts the servers.
param([Parameter(Mandatory)][string]$Address)
$ErrorActionPreference = 'Stop'
function Assert-Ok { if ($LASTEXITCODE -ne 0) { throw 'The command above failed.' } }

$envFile = Join-Path $PSScriptRoot '.env'
if (-not (Test-Path $envFile)) { throw 'Run make-env.ps1 first.' }
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$archive = Join-Path $env:TEMP 'hunarx.tar.gz'
$server = "azureuser@$Address"

# git archive takes committed files only, so no keys or recordings go with it.
git -C $root archive --format=tar.gz -o $archive HEAD .dockerignore backend integrity contracts deploy; Assert-Ok
ssh $server 'cloud-init status --wait >/dev/null; mkdir -p hunarx'; Assert-Ok
scp $archive "${server}:hunarx.tar.gz"; Assert-Ok
ssh $server 'tar -xzf hunarx.tar.gz -C hunarx'; Assert-Ok
scp $envFile "${server}:hunarx/deploy/azure/.env"; Assert-Ok
ssh $server 'chmod 600 hunarx/deploy/azure/.env && cd hunarx/deploy/azure && sudo docker compose up -d --build'; Assert-Ok

Write-Host "Started. Checking https://$Address/health (the certificate can take a minute)."
Start-Sleep -Seconds 45
# "degraded" is expected until Judge0 and the AI keys are set.
curl.exe -sS "https://$Address/health"
Write-Host ''
