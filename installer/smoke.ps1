# Exercise the packaged binaries with a disposable per-run root and HKCU test key.
[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$Setup, [switch]$Launch)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$id = [Guid]::NewGuid().ToString('N')
# Match the installer, including when TMP and TEMP differ or use 8.3 aliases.
$root = Join-Path ([IO.Path]::GetTempPath()) ('SoftneerTest-' + $id)
$key = 'HKCU:\Software\SoftneerTest-' + $id
$target = Join-Path $root 'Softneer'
$setupCopy = Join-Path $root 'Setup.exe'
$main = Join-Path $target 'Softneer.exe'
$remove = Join-Path $target 'Uninstall.exe'
$menu = Join-Path $root 'Menu.lnk'
$desktop = Join-Path $root 'Desktop.lnk'
$profile = Join-Path $target 'SoftneerData\my-profile.txt'
$project = Join-Path $target 'keep.softneer.json'
$log = Join-Path $root 'errors.txt'

function Invoke-SoftneerTest([string]$file, [int]$expected = 0) {
    $run = Start-Process -FilePath $file -ArgumentList @('/S', ('/test:' + $id)) -WorkingDirectory $root -Wait -PassThru -RedirectStandardError $log
    if ($run.ExitCode -ne $expected) {
        Get-Content -LiteralPath $log
        throw "Exit $($run.ExitCode) from $file"
    }
}

function Assert-SoftneerTest([bool]$ok, [string]$description) {
    if (!$ok) { throw $description }
    Write-Output "PASS $description"
}
function Wait-SoftneerTestExit {
    # The Electron GPU and network helpers can survive the window briefly.
    for ($pass = 0; $pass -lt 80; $pass++) {
        $running = @(Get-Process -Name Softneer -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $main })
        if ($running.Count -eq 0) { return }
        Start-Sleep -Milliseconds 250
    }
    throw 'Timed out waiting for isolated app helpers to exit.'
}

if ((Test-Path -LiteralPath $root) -or (Test-Path -LiteralPath $key)) {throw 'Already present.'}
New-Item -ItemType Directory -Path $root | Out-Null
try {
    Copy-Item -LiteralPath $Setup -Destination $setupCopy
    New-Item -Path $target -ItemType Directory | Out-Null
    [IO.File]::WriteAllText($main, 'unowned')
    Invoke-SoftneerTest $setupCopy 1
    Assert-SoftneerTest ((Get-Content -LiteralPath $main -Raw) -eq 'unowned') 'Reject unowned binary without changing it'
    Remove-Item -LiteralPath $main
    Invoke-SoftneerTest $setupCopy
    Assert-SoftneerTest ((Test-Path $remove) -and (Test-Path $main)) 'Install'
    Assert-SoftneerTest ((Get-ItemProperty -LiteralPath $key).DisplayVersion -eq '1.2.0') 'Registration'
    $shell = New-Object -ComObject WScript.Shell
    foreach ($link in @($desktop, $menu)) {
        if (!(Test-Path -LiteralPath $link)) { throw "Shortcut missing: $link" }
        $actual = $shell.CreateShortcut($link).TargetPath
        $destination = (Get-Item -LiteralPath $actual).FullName
        $expected = (Get-Item -LiteralPath $main).FullName
        if ($destination -ne $expected) { throw "Shortcut points to $destination instead of $expected" }
        Write-Output "PASS Shortcut target $link"
    }
    if ($Launch) {
        $app = Start-Process -FilePath $main -WorkingDirectory $target -PassThru
        try {
            $clock = [Diagnostics.Stopwatch]::StartNew()
            do {
                Start-Sleep -Milliseconds 250
                $app.Refresh()
            } until ($app.HasExited -or ($app.MainWindowTitle -like '*| Softneer') -or $clock.ElapsedMilliseconds -gt 30000)
            Assert-SoftneerTest (!$app.HasExited -and $app.Responding -and ($app.MainWindowTitle -like '*| Softneer')) 'Installed window starts and responds'
        } finally {
            if (!$app.HasExited) {
                $null = $app.CloseMainWindow()
                if (!$app.WaitForExit(10000)) { $app.Kill(); $app.WaitForExit() }
            }
        }
        Wait-SoftneerTestExit
        Assert-SoftneerTest (Test-Path -LiteralPath (Split-Path -Parent $profile)) 'Installed app creates isolated data folder'
    }
    New-Item -Path (Split-Path -Parent $profile) -ItemType Directory -Force | Out-Null
    [IO.File]::WriteAllText($profile, 'profile')
    [IO.File]::WriteAllText($project, 'project')
    Invoke-SoftneerTest $setupCopy
    Assert-SoftneerTest ((Get-Content $profile -Raw) -eq 'profile' -and (Get-Content $project -Raw) -eq 'project') 'Update preserves profile and project'
    $changed = Join-Path $target 'resources\app\index.html'
    [IO.File]::WriteAllText($changed, 'changed')
    Invoke-SoftneerTest $remove
    Assert-SoftneerTest (!(Test-Path $main) -and !(Test-Path $remove) -and !(Test-Path $key)) 'Uninstall removes program and registration'
    Assert-SoftneerTest (!(Test-Path $desktop) -and !(Test-Path $menu)) 'No stale shortcuts'
    Assert-SoftneerTest ((Get-Content $profile -Raw) -eq 'profile' -and (Get-Content $project -Raw) -eq 'project') 'Uninstall preserves profile and project'
    Assert-SoftneerTest ((Get-Content $changed -Raw) -eq 'changed') 'Uninstall retains locally changed package file'
} finally {
    Wait-SoftneerTestExit
    if (Test-Path -LiteralPath $key) { Remove-Item -LiteralPath $key -Force }
    if (Test-Path -LiteralPath $root) { Remove-Item -LiteralPath $root -Recurse -Force }
}
