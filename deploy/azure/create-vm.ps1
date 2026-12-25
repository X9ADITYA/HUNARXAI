# Creates the VM. This starts spending Azure credit. Run "az login" first.
param(
    [string]$Location = 'centralindia',
    [string]$Size = 'Standard_B2s',
    [string]$Group = 'hunarx',
    # Becomes <DnsName>.<Location>.cloudapp.azure.com, so it must be unused.
    [string]$DnsName = "hunarx-$(Get-Random -Minimum 1000 -Maximum 9999)"
)
$ErrorActionPreference = 'Stop'
function Assert-Ok { if ($LASTEXITCODE -ne 0) { throw 'The az command above failed.' } }

az account show --query name -o tsv; Assert-Ok
Write-Host "About to create a $Size VM with a 64 GB disk in $Location. It costs credit until deleted."
if ((Read-Host 'Type yes to continue') -ne 'yes') { return }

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
