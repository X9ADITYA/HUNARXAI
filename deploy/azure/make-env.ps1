# Writes deploy/azure/.env from your local .env. Values are never printed.
# Passwords made on an earlier run are kept, because the database already uses them.
param([Parameter(Mandatory)][string]$SiteAddress)
$ErrorActionPreference = 'Stop'

function Read-EnvFile($Path) {
    $values = @{}
    if (Test-Path $Path) {
        foreach ($line in Get-Content $Path -Encoding UTF8) {
            if ($line -match '^\s*([A-Z0-9_]+)\s*=(.*)$') { $values[$Matches[1]] = $Matches[2].Trim() }
        }
    }
    $values
}

function New-Secret {
    $bytes = New-Object byte[] 32
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    -join ($bytes | ForEach-Object { $_.ToString('x2') })
}

$target = Join-Path $PSScriptRoot '.env'
$local = Read-EnvFile (Join-Path $PSScriptRoot '..\..\.env')
$old = Read-EnvFile $target
$made = 'POSTGRES_PASSWORD', 'JWT_SECRET', 'SERVICE_KEY'

$lines = foreach ($line in Get-Content (Join-Path $PSScriptRoot '.env.example')) {
    if ($line -notmatch '^([A-Z0-9_]+)=(.*)$') { continue }
    $name = $Matches[1]; $value = $Matches[2]
    if ($name -eq 'SITE_ADDRESS') { $value = $SiteAddress }
    elseif ($name -eq 'FRONTEND_ORIGIN') { }
    elseif ($old[$name]) { $value = $old[$name] }
    elseif ($made -contains $name) { $value = New-Secret }
    elseif ($local[$name]) { $value = $local[$name] }
    if ($name -eq 'DEMO_LOGIN') {
        $value = ($value -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ -and $_ -ne 'reviewer' }) -join ','
    }
    # A Judge0 address on this PC means nothing on the server.
    if ($name -eq 'JUDGE0_URL' -and $value -match 'localhost|127\.0\.0\.1') { $value = '' }
    "$name=$value"
}

[IO.File]::WriteAllText($target, (($lines -join "`n") + "`n"))
$empty = $lines | Where-Object { $_ -match '=$' } | ForEach-Object { $_.TrimEnd('=') }
Write-Host "Wrote $target"
Write-Host "Left blank: $($empty -join ', ')"
