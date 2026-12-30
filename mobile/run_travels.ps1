# Runs the Kalai Travels (owner + customer) app on a phone connected by USB.
# First time: node mobile/tool/make_env.mjs   (from the project root) to create env/dev.json.
$ErrorActionPreference = "Stop"
Set-Location "$PSScriptRoot\owner_customer"
if (-not (Test-Path "..\env\dev.json")) { Write-Error "Missing mobile\env\dev.json. Run: node mobile/tool/make_env.mjs" }
flutter devices
flutter run --dart-define-from-file=../env/dev.json @args
