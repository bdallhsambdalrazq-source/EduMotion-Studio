$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$releaseDir = Join-Path $root 'release'
$logsDir = Join-Path $root 'build-logs'
New-Item -ItemType Directory -Force -Path $logsDir | Out-Null
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$logFile = Join-Path $logsDir "windows-release-$stamp.log"
Start-Transcript -Path $logFile -Force | Out-Null

$stepResults = @()

function Invoke-Step([string]$Label, [string]$Command, [string[]]$Arguments) {
  $sw = [System.Diagnostics.Stopwatch]::StartNew()
  Write-Host "`n========== $Label ==========" -ForegroundColor Cyan
  & $Command @Arguments
  $code = $LASTEXITCODE
  $sw.Stop()
  $secs = [math]::Round($sw.Elapsed.TotalSeconds, 2)
  if ($code -ne 0) {
    $script:stepResults += "FAIL: $Label (exit $code, ${secs}s)"
    throw "فشلت الخطوة '$Label' برمز خروج $code بعد ${secs}ث. راجع السجل: $logFile"
  }
  $script:stepResults += "PASS: $Label (${secs}s)"
}

try {
  $null = Get-Command node -ErrorAction Stop
  $nodeVersionText = (& node -p "process.versions.node").Trim()
  $nodeVersion = [version]$nodeVersionText
  if ($nodeVersion -lt [version]'22.12.0') {
    throw "يلزم Node.js 22.12.0 أو أحدث لإعدادات البناء الحالية. الإصدار الحالي: $nodeVersionText"
  }
  $npmVersionText = (& npm -v).Trim()

  Write-Host "Node.js: $nodeVersionText | npm: $npmVersionText"
  Write-Host "Project: $root"
  Write-Host 'تنبيه: هذا السكربت لا يحذف بيانات المستخدم ولا يدّعي وجود توقيع رقمي غير حقيقي.'

  Invoke-Step 'Install dependencies' 'npm' @('install', '--no-audit', '--no-fund')
  if (-not (Test-Path -LiteralPath (Join-Path $root 'package-lock.json') -PathType Leaf)) {
    throw "لم يتم إنشاء package-lock.json بعد npm install."
  }

  Invoke-Step 'Static release audit' 'npm' @('run', 'audit:release')
  Invoke-Step 'Web TypeScript check' 'npm' @('run', 'typecheck')
  Invoke-Step 'Electron TypeScript check' 'npm' @('run', 'electron:typecheck')
  Invoke-Step 'Unit tests' 'npm' @('test')
  Invoke-Step 'Desktop build (single pass)' 'npm' @('run', 'build:desktop')
  Invoke-Step 'Post-build smoke test' 'node' @('scripts/smoke-test-build.mjs')

  # Run electron-builder directly so build:desktop is NOT executed twice
  Invoke-Step 'Package Windows NSIS installer' 'npx' @('--no-install', 'electron-builder', '--config', 'electron-builder.yml', '--win', 'nsis')

  $installer = Join-Path $releaseDir 'EduMotion Studio Setup.exe'
  if (-not (Test-Path -LiteralPath $installer -PathType Leaf)) {
    throw "انتهى أمر البناء دون العثور على المثبّت المتوقع: $installer"
  }
  $updateMetadata = Join-Path $releaseDir 'latest.yml'
  if (-not (Test-Path -LiteralPath $updateMetadata -PathType Leaf)) {
    throw "لم يتم إنشاء بيانات التحديث المطلوبة: $updateMetadata"
  }
  $installerName = Split-Path -Leaf $installer
  $githubAssetName = $installerName -replace '\s+', '.'
  $updateMetadataText = Get-Content -LiteralPath $updateMetadata -Raw
  if ($updateMetadataText -notmatch [regex]::Escape($installerName) -or $updateMetadataText -notmatch 'sha512:') {
    throw "بيانات latest.yml لا تشير إلى المثبّت أو لا تتضمن بصمة SHA-512 صالحة."
  }
  # GitHub normalizes spaces in release asset names to periods.
  $updateMetadataText = $updateMetadataText.Replace($installerName, $githubAssetName)
  [System.IO.File]::WriteAllText($updateMetadata, $updateMetadataText, [System.Text.UTF8Encoding]::new($false))
  $updateMetadataText = Get-Content -LiteralPath $updateMetadata -Raw
  $urlPattern = '(?m)^\s*-\s*url:\s*{0}\s*$' -f [regex]::Escape($githubAssetName)
  $pathPattern = '(?m)^path:\s*{0}\s*$' -f [regex]::Escape($githubAssetName)
  if ($updateMetadataText -notmatch $urlPattern -or $updateMetadataText -notmatch $pathPattern) {
    throw "بيانات latest.yml لا تستخدم اسم المثبّت كما سيظهر ضمن أصول GitHub Releases."
  }

  $installerInfo = Get-Item -LiteralPath $installer
  if ($installerInfo.Length -le 0) {
    throw "ملف المثبّت فارغ: $installer"
  }

  Invoke-Step 'Generate and verify SHA256SUMS.txt' 'node' @('scripts/generate-hashes.mjs', '--require-installer')
  $sumsPath = Join-Path $releaseDir 'SHA256SUMS.txt'
  if (-not (Test-Path -LiteralPath $sumsPath -PathType Leaf)) {
    throw "لم يتم إنشاء ملف البصمات: $sumsPath"
  }

  $hash = Get-FileHash -LiteralPath $installer -Algorithm SHA256
  $sig = Get-AuthenticodeSignature -FilePath $installer
  $sigStatus = if ($sig.Status -eq 'Valid') { "Signed ($($sig.SignerCertificate.Subject))" } else { "Unsigned / $($sig.Status)" }

  $manifest = Join-Path $releaseDir 'BUILD-MANIFEST.txt'
  @(
    "Product: EduMotion Studio"
    "Version: $((Get-Content (Join-Path $root 'package.json') -Raw | ConvertFrom-Json).version)"
    "Built: $(Get-Date -Format o)"
    "OS: $([System.Environment]::OSVersion.VersionString)"
    "Node: $nodeVersionText"
    "npm: $npmVersionText"
    "Installer: $installer"
    "InstallerSizeBytes: $($installerInfo.Length)"
    "SHA256: $($hash.Hash)"
    "CodeSigning: $sigStatus"
    "SmokeTest: PASSED (scripts/smoke-test-build.mjs)"
    "InteractiveInstallerTest: Requires manual or UI-automated Windows install/uninstall verification"
    ""
    "Steps:"
  ) + $stepResults | Set-Content -LiteralPath $manifest -Encoding UTF8

  Write-Host "`nنجح البناء. المثبّت: $installer ($($installerInfo.Length) bytes)" -ForegroundColor Green
  Write-Host "SHA256: $($hash.Hash)"
  Write-Host "CodeSigning: $sigStatus"
  Write-Host "SHA256SUMS: $sumsPath"
  Write-Host "Manifest: $manifest"
}
catch {
  Write-Error $_
  Write-Host "فشل البناء. احتفظ بالسجل وأرسله للمراجعة: $logFile" -ForegroundColor Red
  exit 1
}
finally {
  Stop-Transcript | Out-Null
}
