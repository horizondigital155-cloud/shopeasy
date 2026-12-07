$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path

if (!(Test-Path (Join-Path $root 'server\index.js'))) { throw 'Run this script from ShopEasy project root (the folder containing server\index.js).' }
if (!(Test-Path (Join-Path $root 'client\package.json'))) { throw 'client\package.json not found.' }

$serverFile = Join-Path $root 'server\index.js'
$serverText = [System.IO.File]::ReadAllText($serverFile)
$listenPattern = "(?s)app\.listen\(PORT,\s*'0\.0\.0\.0',\s*\(\)\s*=>\s*\{\s*console\.log\(`\[ShopEasy\] API listening on http://0\.0\.0\.0:\$\{PORT\}`\);\s*\}\);"
$match = [regex]::Match($serverText, $listenPattern)
if (!$match.Success) {
    if ($serverText -match "process\.env\.VERCEL\s*!==\s*'1'") {
        Write-Host 'Server already has Vercel listen guard.' -ForegroundColor Yellow
    } else {
        throw 'Could not safely locate the expected app.listen block. No files changed.'
    }
} else {
    $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
    Copy-Item $serverFile "$serverFile.before-vercel-$stamp.bak"
    $replacement = @'
if (process.env.VERCEL !== '1') {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[ShopEasy] API listening on http://0.0.0.0:${PORT}`);
  });
}
'@
    $serverText = $serverText.Substring(0, $match.Index) + $replacement + $serverText.Substring($match.Index + $match.Length)
    $utf8 = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($serverFile, $serverText, $utf8)
    Write-Host "Backend listen guard added. Backup: $serverFile.before-vercel-$stamp.bak" -ForegroundColor Green
}

$patchRoot = $PSScriptRoot
$targets = @(
    @{ Source = (Join-Path $patchRoot 'api\[...path].js'); Target = (Join-Path $root 'api\[...path].js') },
    @{ Source = (Join-Path $patchRoot 'package.json'); Target = (Join-Path $root 'package.json') },
    @{ Source = (Join-Path $patchRoot 'vercel.json'); Target = (Join-Path $root 'vercel.json') }
)
foreach ($item in $targets) {
    if (!(Test-Path $item.Source)) { throw "Patch source missing: $($item.Source)" }
    $parent = Split-Path $item.Target -Parent
    New-Item -ItemType Directory -Force -Path $parent | Out-Null
    if (Test-Path $item.Target) {
        $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
        Copy-Item $item.Target "$($item.Target).before-vercel-$stamp.bak"
    }
    Copy-Item $item.Source $item.Target -Force
    Write-Host "Installed: $($item.Target)" -ForegroundColor Green
}

node --check $serverFile
if ($LASTEXITCODE -ne 0) { throw 'Backend syntax check failed.' }
node --check (Join-Path $root 'api\[...path].js')
if ($LASTEXITCODE -ne 0) { throw 'Vercel API handler syntax check failed.' }
Write-Host 'SUCCESS: Vercel deployment files installed and syntax checks passed.' -ForegroundColor Green
Write-Host 'Next: change Vercel Project Root Directory to . (repo root), then deploy preview first.' -ForegroundColor Cyan
