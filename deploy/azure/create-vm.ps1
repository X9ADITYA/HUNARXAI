# Creates the VM. This starts spending Azure credit. Run "az login" first.
param(
    # Student subscriptions allow only a few regions.
    [string]$Location = 'eastasia',
    [string]$Size = 'Standard_B2als_v2',  # 2 vCPU, 4 GB, about $38 a month
    [string]$Group = 'hunarx',
    # Becomes <DnsName>.<Location>.cloudapp.azure.com, so it must be unused.
    [string]$DnsName = "hunarx-$(Get-Random -Minimum 1000 -Maximum 9999)",
    # Skips the question, for running without a keyboard.
    [switch]$Yes
)
$ErrorActionPreference = 'Stop'
function Assert-Ok { if ($LASTEXITCODE -ne 0) { throw 'The az command above failed.' } }

az account show --query name -o tsv; Assert-Ok
Write-Host "About to create a $Size VM with a 64 GB disk in $Location. It costs credit until deleted."
if (-not $Yes -and (Read-Host 'Type yes to continue') -ne 'yes') { return }

az group create --name $Group --location $Location -o none; Assert-Ok
az vm create --resource-group $Group --name hunarx-vm --size $Size `
    --image Canonical:0001-com-ubuntu-server-jammy:22_04-lts-gen2:latest `
    --os-disk-size-gb 64 --admin-username azureuser --generate-ssh-keys `
    --public-ip-sku Standard --public-ip-address-dns-name $DnsName `
    --custom-data (Join-Path $PSScriptRoot 'cloud-init.sh') -o none; Assert-Ok
# SSH (22) is opened by az itself and accepts keys only. Nothing else but the web ports.
az vm open-port --resource-group $Group --name hunarx-vm --port 80,443 -o none; Assert-Ok

$address = "$DnsName.$Location.cloudapp.azure.com"
Write-Host "VM ready: $address"
Write-Host "Next:  .\make-env.ps1 -SiteAddress $address"
Write-Host "Then:  .\deploy.ps1 -Address $address"
