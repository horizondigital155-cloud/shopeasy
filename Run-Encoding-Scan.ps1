$ErrorActionPreference = "Continue"

$Project = "C:\Users\chopr\Desktop\MERTA ROAD DELIVERY\ShopEasy-no-signup-otp\ShopEasy-Normal-Login-Rider-Dashboard\instacart"
$Report = Join-Path $Project "encoding-scan-report.txt"

$Extensions = @(".js",".jsx",".ts",".tsx",".html",".css",".scss",".json",".txt",".py",".md",".xml",".yml",".yaml")
$Exclude = @("node_modules","dist","build",".git",".next","coverage",".venv","venv")

$Patterns = @(
    @{Name="MOJIBAKE_E2"; Regex='[\u00E2][\u20AC\u0080-\u00BF\u2018-\u201F]'},
    @{Name="MOJIBAKE_C2"; Regex='\u00C2[\u00A0-\u00BF]'},
    @{Name="MOJIBAKE_C3"; Regex='\u00C3[\u0080-\u00BF\u00A0-\u00BF]'},
    @{Name="MOJIBAKE_F0"; Regex='\u00F0[\u0090-\u00BF]'},
    @{Name="REPLACEMENT_CHAR"; Regex='\uFFFD'}
)

$Results = New-Object System.Collections.Generic.List[string]
$Scanned = 0
$Issues = 0
$Errors = 0

$Results.Add("SHOPEASY ENCODING SCAN REPORT")
$Results.Add("Project: $Project")
$Results.Add("Date: $(Get-Date)")
$Results.Add("========================================")

if (!(Test-Path -LiteralPath $Project)) {
    throw "Project folder does not exist: $Project"
}

$Files = Get-ChildItem -LiteralPath $Project -Recurse -File -ErrorAction SilentlyContinue |
    Where-Object {
        ($Extensions -contains $_.Extension.ToLowerInvariant()) -and
        -not ($_.FullName -split '[\\/]' | Where-Object { $Exclude -contains $_ })
    }

foreach ($File in $Files) {
    try {
        $Content = [System.IO.File]::ReadAllText($File.FullName)
        $Scanned++
        $Lines = $Content -split "`r?`n"

        for ($i = 0; $i -lt $Lines.Count; $i++) {
            $Line = $Lines[$i]
            $Found = @()

            foreach ($Pattern in $Patterns) {
                if ([regex]::IsMatch($Line, $Pattern.Regex)) {
                    $Found += $Pattern.Name
                }
            }

            if ($Found.Count -gt 0) {
                $Issues++
                $Relative = $File.FullName.Substring($Project.Length).TrimStart('\')
                $Results.Add("")
                $Results.Add("FILE: $Relative")
                $Results.Add("LINE: $($i + 1)")
                $Results.Add("TYPE: $($Found -join ', ')")
                $Results.Add("TEXT: $Line")
                $Results.Add("----------------------------------------")
            }
        }
    }
    catch {
        $Errors++
        $Results.Add("READ ERROR: $($File.FullName)")
    }
}

$Results.Add("")
$Results.Add("========================================")
$Results.Add("FILES SCANNED: $Scanned")
$Results.Add("POTENTIAL ISSUE LINES: $Issues")
$Results.Add("READ ERRORS: $Errors")
$Results.Add("SCAN ONLY - NO PROJECT FILES MODIFIED")

$Results | Set-Content -LiteralPath $Report -Encoding UTF8

Write-Host ""
Write-Host "SCAN COMPLETED" -ForegroundColor Green
Write-Host "FILES SCANNED: $Scanned"
Write-Host "POTENTIAL ISSUES: $Issues"
Write-Host "READ ERRORS: $Errors"
Write-Host "REPORT: $Report" -ForegroundColor Cyan

Start-Process notepad.exe -ArgumentList "`"$Report`""