# Installs the status line for the current user. settings.json is backed up first.
# -StatusLineOnly skips the mod (no Desktop app panel, no "Last message" marker).
param([string]$ClaudeDir = (Join-Path $HOME '.claude'), [switch]$StatusLineOnly)
$ErrorActionPreference = 'Stop'

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw 'Node.js is required: https://nodejs.org'
}

New-Item -ItemType Directory -Force $ClaudeDir | Out-Null
$script = Join-Path $ClaudeDir 'lighthouse-statusline.js'
Copy-Item (Join-Path $PSScriptRoot 'statusline.js') $script -Force

# The mod adds the Desktop app panel and the last message marker.
if (-not $StatusLineOnly) {
    $mod = Join-Path $ClaudeDir 'skills\lighthouse'
    New-Item -ItemType Directory -Force $mod | Out-Null
    Copy-Item (Join-Path $PSScriptRoot 'mod\*') $mod -Recurse -Force
}

$settingsFile = Join-Path $ClaudeDir 'settings.json'
if (Test-Path $settingsFile) {
    Copy-Item $settingsFile "$settingsFile.$(Get-Date -Format 'yyyyMMdd-HHmmss').bak"
    $settings = [IO.File]::ReadAllText($settingsFile) | ConvertFrom-Json
} else {
    $settings = New-Object PSObject
}

if ($null -eq $settings) { $settings = New-Object PSObject }
$command = "node `"$($script -replace '\\', '/')`""
$statusLine = [pscustomobject]@{ type = 'command'; command = $command; refreshInterval = 1 }
$settings | Add-Member -NotePropertyName statusLine -NotePropertyValue $statusLine -Force
[IO.File]::WriteAllText($settingsFile, ($settings | ConvertTo-Json -Depth 20), (New-Object Text.UTF8Encoding($false)))

Write-Host 'Installed. Restart Claude Code.'
