# Build only on a fresh Windows x64 CI runner. Never install on a developer machine.
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
if ($env:RUNNER_OS -ne 'Windows' -or $env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') {
    throw 'Windows GitHub-hosted runner required'
}
if ($env:VITE_SUPABASE_PUBLISHABLE_KEY -cnotmatch '^sb_publishable_[a-zA-Z0-9_-]+$') { throw 'Client configuration missing' }
$root = (Get-Location).Path
$out = Join-Path $root release
New-Item $out -ItemType Directory | Out-Null
$env:CARGO_TARGET_DIR = Join-Path $env:RUNNER_TEMP 'target'
$env:CARGO_PROFILE_RELEASE_LTO = 'off'
$env:CARGO_PROFILE_RELEASE_CODEGEN_UNITS = '16'
$env:CARGO_PROFILE_RELEASE_OPT_LEVEL = 's'
$env:CI = 'true'
$env:TAURI_CLI_NO_DEV_SERVER_WAIT = 'true'
node --version
npm.cmd --version
rustc --version
cargo --version
function Confirm-Version([string]$Path, [string]$Expected) {
    $info = (Get-Item -LiteralPath $Path).VersionInfo
    $ver = "$($info.FileMajorPart).$($info.FileMinorPart).$($info.FileBuildPart)"
    if ($ver -ne $Expected) { throw "Unexpected version $ver for $Path" }
    Write-Output "Verified $Path version $ver"
}
function Build-WindowsApplication([string]$App,[string]$Version,[string]$Legacy,[string]$Asset) {
    Push-Location $App
    try {
        $config = Get-Content src-tauri/tauri.conf.json -Raw | ConvertFrom-Json
        if ($config.version -ne $Version) { throw 'Configuration version mismatch' }
        npm.cmd ci --no-fund --no-audit
        if ($App -eq 'companion') { node --experimental-strip-types ../distribution/media.test.cjs }
        if ($App -eq 'companion') { node tests/sound.test.mjs; node tests/profile-layout.mjs; node tests/tools-layout.mjs; node tests/staff-tickets.mjs; node tests/squads-layout.mjs; node tests/squads-layout.mjs --search; node tests/squads-layout.mjs --listings }
        npm.cmd run tauri -- build --ci --target x86_64-pc-windows-msvc --bundles nsis
        if ($App -eq 'companion') {
            cargo test --locked --release --manifest-path src-tauri/Cargo.toml --target x86_64-pc-windows-msvc --lib detection::windows::tests
        }
        git diff --exit-code -- src-tauri/Cargo.lock package-lock.json
        $build = Join-Path $env:CARGO_TARGET_DIR 'x86_64-pc-windows-msvc/release'
        $bins = @(Get-ChildItem "$build/bundle/nsis" -Filter "*_${Version}_x64-setup.exe")
        if ($bins.Count -ne 1 -or $bins[0].Length -lt 500000) { throw "No unique installer for $App" }
        $bin = Join-Path $build "$App.exe"
        $dest = Join-Path $out $Asset
        Copy-Item -LiteralPath $bins[0].FullName -Destination $dest
        Confirm-Version $bin $Version
        # Simulate the old installation location using a harmless fixture.
        $folder = Join-Path $env:LOCALAPPDATA $Legacy
        if (Test-Path $folder) { throw 'Existing application directory in test machine' }
        New-Item $folder -ItemType Directory | Out-Null
        $installed = Join-Path $folder "$App.exe"
        Set-Content -LiteralPath $installed -Value 'GameMate test fixture'
        $proc = Start-Process -FilePath $dest -ArgumentList '/S' -PassThru
        if (-not $proc.WaitForExit(120000) -or $proc.ExitCode -ne 0) { throw "Install failed for $App" }
        Confirm-Version $installed $Version
        node ../distribution/check-install.cjs $bin $installed
        $appProcess = Start-Process -FilePath $installed -PassThru
        if ($appProcess.WaitForExit(7000)) { throw "$App exited immediately" }
        Stop-Process -Id $appProcess.Id -ErrorAction SilentlyContinue
        Write-Output "$App startup verified"
    } finally { Pop-Location }
}
Build-WindowsApplication 'companion' '1.0.41' 'GameMate Companion' 'HUSHBACK.Companion_x64-setup.exe'
Build-WindowsApplication 'launcher' '0.2.3' 'launcher' 'launcher_x64-setup.exe'
Copy-Item "$out/HUSHBACK.Companion_x64-setup.exe" "$out/GameMate.Companion_x64-setup.exe"
Copy-Item "$root/distribution/notes.md" "$out/notes.md"
$hashes = Get-ChildItem $out -Filter '*.exe' | ForEach-Object {
    (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant() + '  ' + $_.Name
}
[IO.File]::WriteAllText("$out/SHA256SUMS.txt", ($hashes -join "`n") + "`n", [Text.Encoding]::ASCII)
