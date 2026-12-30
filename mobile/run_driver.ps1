# Runs the Kalai Travels Driver app on a phone connected by USB.
$ErrorActionPreference = "Stop"
Set-Location "$PSScriptRoot\driver"
if (-not (Test-Path "..\env\dev.json")) { Write-Error "Missing mobile\env\dev.json. Run: node mobile/tool/make_env.mjs" }
flutter devices
flutter run --dart-define-from-file=../env/dev.json @args
