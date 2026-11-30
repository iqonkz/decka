# `npm run release:collect`: gathers release\ (installer, latest.json, SHA256SUMS.txt + .sig, notes.md; the APK with `-- --apk`); the key comes from DPAPI files.
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "updater-key.ps1")
Set-UpdaterEnv
Push-Location (Join-Path $PSScriptRoot "..")
try {
  # `-- --apk` adds the phone app to the release (T38.G).
  node tools/collect-release.mjs @args
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} finally {
  Pop-Location
  Clear-UpdaterEnv
}
