# Claude Code Installation Script for Windows (PowerShell)
# Usage: irm https://claude.ai/install.ps1 | iex

$ErrorActionPreference = "Stop"

# Parse command line arguments
$Target = if ($args.Count -gt 0) { $args[0] } else { $null }

# Validate target if provided
if ($Target -and $Target -notmatch '^(stable|latest|[0-9]+\.[0-9]+\.[0-9]+(-[^\s]+)?)$') {
    Write-Error "Usage: install.ps1 [stable|latest|VERSION]"
    exit 1
}

$GCS_BUCKET = "https://storage.googleapis.com/claude-code-dist-86c565f3-f756-42ad-8dfa-d59b1c096819/claude-code-releases"
$DOWNLOAD_DIR = Join-Path $env:USERPROFILE ".claude\downloads"

# Detect platform
$arch = switch ([System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture) {
    "X64"  { "x64" }
    "Arm64" { "arm64" }
    default {
        Write-Error "Unsupported architecture: $_"
        exit 1
    }
}

$platform = "win32-$arch"

# Create download directory
if (-not (Test-Path $DOWNLOAD_DIR)) {
    New-Item -ItemType Directory -Path $DOWNLOAD_DIR -Force | Out-Null
}

# Download latest version string
Write-Host "Downloading Claude Code..."
try {
    $version = (Invoke-RestMethod -Uri "$GCS_BUCKET/latest" -UseBasicParsing).Trim()
} catch {
    Write-Error "Failed to fetch latest version: $_"
    exit 1
}

# Download manifest and extract checksum
try {
    $manifest = Invoke-RestMethod -Uri "$GCS_BUCKET/$version/manifest.json" -UseBasicParsing
} catch {
    Write-Error "Failed to download manifest: $_"
    exit 1
}

# Extract checksum for our platform
$checksum = $null
if ($manifest.platforms.$platform) {
    $checksum = $manifest.platforms.$platform.checksum
}

if (-not $checksum -or $checksum -notmatch '^[a-f0-9]{64}$') {
    Write-Error "Platform $platform not found in manifest"
    exit 1
}

# Download binary
$binaryPath = Join-Path $DOWNLOAD_DIR "claude-$version-$platform.exe"
try {
    Invoke-WebRequest -Uri "$GCS_BUCKET/$version/$platform/claude.exe" -OutFile $binaryPath -UseBasicParsing
} catch {
    Remove-Item -Path $binaryPath -Force -ErrorAction SilentlyContinue
    Write-Error "Download failed: $_"
    exit 1
}

# Verify checksum
$actual = (Get-FileHash -Path $binaryPath -Algorithm SHA256).Hash.ToLower()
if ($actual -ne $checksum) {
    Remove-Item -Path $binaryPath -Force -ErrorAction SilentlyContinue
    Write-Error "Checksum verification failed"
    exit 1
}

# Run claude install to set up launcher and shell integration
Write-Host "Setting up Claude Code..."
$installArgs = @("install")
if ($Target) {
    $installArgs += $Target
}

& $binaryPath @installArgs
if ($LASTEXITCODE -ne 0) {
    Remove-Item -Path $binaryPath -Force -ErrorAction SilentlyContinue
    Write-Error "Installation failed"
    exit 1
}

# Clean up downloaded file
Remove-Item -Path $binaryPath -Force -ErrorAction SilentlyContinue

Write-Host ""
Write-Host "Installation complete!" -ForegroundColor Green
Write-Host ""
