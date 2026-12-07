
$ErrorActionPreference = "Stop"

$file = Join-Path $PSScriptRoot "auth-routes.js"

if (!(Test-Path $file)) {
    throw "auth-routes.js not found"
}

$source = Get-Content -LiteralPath $file -Raw

$pattern = '(?s)      await sendOtpEmail\(\{\r?\n.*?      if \(saveError\) throw saveError;'

$matches = [regex]::Matches($source, $pattern)

if ($matches.Count -ne 1) {
    throw "Expected exactly one OTP block; found $($matches.Count). No changes made."
}

$newBlock = @'
      const { error: saveError } = await supabase.from('email_otps').upsert({
        email, otp_hash: otpHash(email, otp), purpose, phone,
        name: purpose === 'register' ? name : null,
        expires: now + 5 * 60 * 1000, attempts: 0, last_sent: now
      }, { onConflict: 'email' });
      if (saveError) throw saveError;

      try {
        await sendOtpEmail({
          to: email,
          subject: purpose === 'register' ? 'ShopEasy signup verification code' : 'ShopEasy password reset code',
          text: `Your ShopEasy ${purpose === 'register' ? 'signup verification' : 'password reset'} code is ${otp}. It expires in 5 minutes. Do not share it.`,
          html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px"><h2>ShopEasy ${purpose === 'register' ? 'signup verification' : 'password reset'}</h2><p>Your one-time code is:</p><div style="font-size:32px;font-weight:bold;letter-spacing:8px;padding:16px;background:#f2f7f3;border-radius:8px">${otp}</div><p>This code expires in 5 minutes. Do not share it with anyone.</p></div>`
        });
      } catch (mailError) {
        await supabase.from('email_otps').delete().eq('email', email);
        throw mailError;
      }
'@

$match = $matches[0]
$updated = $source.Substring(0, $match.Index) +
           $newBlock +
           $source.Substring($match.Index + $match.Length)

$backup = "$file.backup-$(Get-Date -Format 'yyyyMMdd-HHmmss')"
Copy-Item -LiteralPath $file -Destination $backup

Set-Content -LiteralPath $file -Value $updated -Encoding UTF8

Push-Location $PSScriptRoot
try {
    node --check .\auth-routes.js

    if ($LASTEXITCODE -ne 0) {
        throw "Syntax check failed"
    }

    Write-Host "OTP PATCH SUCCESSFUL" -ForegroundColor Green
    Write-Host "Backup created: $backup"
}
catch {
    Copy-Item -LiteralPath $backup -Destination $file -Force
    Write-Host "Original file restored from backup" -ForegroundColor Yellow
    throw
}
finally {
    Pop-Location
}
