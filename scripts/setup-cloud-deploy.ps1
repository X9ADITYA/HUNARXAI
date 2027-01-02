# One-time setup so GitHub Actions can deploy (.github/workflows/deploy.yml).
# Run it yourself, on the PC that can already reach the server. It:
#   1. makes a new SSH key, only for GitHub, and allows it on the server;
#   2. stores that key in the repository's secrets;
#   3. copies the public VITE_FIREBASE_* values from .env into repository variables;
#   4. with -FirebaseKeyFile, stores the Firebase service account key as well.
# Everyone with write access to the repository can use these secrets. The SSH key
# opens the server, including its database and settings.
# To take the access away: delete the "hunarx-github-deploy" line from
# ~/.ssh/authorized_keys on the server, and the secrets on GitHub.
param(
    [string]$Address = 'hunarx-9329.eastasia.cloudapp.azure.com',
    [string]$Repo = 'X9ADITYA/HUNARXAI',
    [string]$FirebaseKeyFile
)
$ErrorActionPreference = 'Stop'
function Assert-Ok { if ($LASTEXITCODE -ne 0) { throw 'The command above failed.' } }

# cmd's redirect hands gh the file exactly; a PowerShell pipe would change line endings.
function Set-SecretFromFile($Name, $Path) {
    cmd /c "gh secret set $Name --repo $Repo < `"$Path`""; Assert-Ok
}

if ($FirebaseKeyFile) { $FirebaseKeyFile = (Resolve-Path $FirebaseKeyFile).Path }
gh auth status; Assert-Ok

$key = Join-Path $HOME '.ssh\hunarx_deploy'
if (-not (Test-Path $key)) {
    ssh-keygen -q -t ed25519 -N '""' -C hunarx-github-deploy -f $key; Assert-Ok
}
$public = (Get-Content "$key.pub" -Raw).Trim()
ssh "azureuser@$Address" "grep -qxF '$public' .ssh/authorized_keys || echo '$public' >> .ssh/authorized_keys"; Assert-Ok
ssh -i $key -o IdentitiesOnly=yes -o BatchMode=yes "azureuser@$Address" true; Assert-Ok

# The server's identity, as this PC already trusts it.
$hosts = ssh-keygen -F $Address | Where-Object { $_ -notmatch '^#' }
if (-not $hosts) { throw "$Address is not in known_hosts." }
$hostsFile = New-TemporaryFile
Set-Content $hostsFile $hosts -Encoding ascii
Set-SecretFromFile DEPLOY_KNOWN_HOSTS $hostsFile.FullName
Remove-Item $hostsFile
Set-SecretFromFile DEPLOY_SSH_KEY $key

$envFile = Join-Path $PSScriptRoot '..\.env'
foreach ($line in Get-Content $envFile -Encoding UTF8) {
    if ($line -match '^\s*(VITE_FIREBASE_[A-Z_]+)\s*=\s*(.+?)\s*$') {
        gh variable set $Matches[1] --repo $Repo --body $Matches[2].Trim('"'); Assert-Ok
    }
}

if ($FirebaseKeyFile) {
    Set-SecretFromFile FIREBASE_SERVICE_ACCOUNT $FirebaseKeyFile
    Write-Host "Stored. Now delete $FirebaseKeyFile."
} else {
    Write-Host 'No Firebase key given: deploys will update the servers only.'
}
Write-Host 'Done. To deploy: git push origin HEAD:abhishek/deploy'
