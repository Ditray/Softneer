# Rebuild the desktop artifacts on a clean Windows x64 checkout.
[CmdletBinding()]
param([string]$OutDir = 'build', [string]$RuntimeZip)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$root = Split-Path -Parent $PSScriptRoot
$target = [IO.Path]::GetFullPath($OutDir)
$work = Join-Path $env:TEMP ('SoftneerPackage-' + [Guid]::NewGuid().ToString('N'))
$version = (Get-Content -Raw -Encoding UTF8 (Join-Path $root 'package.json') | ConvertFrom-Json).version
$name = 'Softneer-' + $version
$portable = Join-Path $target ($name + '-Windows-x64.zip')
$setup = Join-Path $target ($name + '-Setup-x64.exe')
if ((Test-Path $portable) -or (Test-Path $setup)) { throw 'Output exists. Select an empty output folder.' }
[IO.Directory]::CreateDirectory($work) | Out-Null
try {
    [IO.Directory]::CreateDirectory($target) | Out-Null
    if (!$RuntimeZip) {
        $RuntimeZip = Join-Path $work 'electron.zip'
        $ProgressPreference = 'SilentlyContinue'
        Invoke-WebRequest -UseBasicParsing -Uri 'https://github.com/electron/electron/releases/download/v44.11.3/electron-v44.11.3-win32-x64.zip' -OutFile $RuntimeZip
    }
    if ((Get-FileHash -LiteralPath $RuntimeZip -Algorithm SHA256).Hash -ne '97fca9b8e9b90cdc88c1efd44160ca4b89b15101721d93c8befcbeb35b93fb59') {throw 'Unexpected Electron checksum'}
    $bundle = Join-Path $work 'Softneer'
    $app = Join-Path $bundle 'resources\app'
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [IO.Compression.ZipFile]::ExtractToDirectory((Resolve-Path -LiteralPath $RuntimeZip).ProviderPath, $bundle)
    Rename-Item -LiteralPath (Join-Path $bundle 'electron.exe') -NewName 'Softneer.exe'
    [IO.Directory]::CreateDirectory($app) | Out-Null
    foreach ($f in @('index.html','styles.css','package.json','desktop','src')) {
        Copy-Item -LiteralPath (Join-Path $root $f) -Destination $app -Recurse
    }
    Copy-Item -LiteralPath (Join-Path $root 'README.md') -Destination (Join-Path $bundle 'README.txt')
    Copy-Item -LiteralPath (Join-Path $root 'docs') -Destination $bundle -Recurse
    [IO.Directory]::CreateDirectory((Join-Path $bundle 'installer')) | Out-Null
    Copy-Item -LiteralPath (Join-Path $root 'installer\README.md') -Destination (Join-Path $bundle 'installer')
    # TEMP may use an 8.3 alias while file.FullName contains a long path.
    # Compose archive paths from names, independent of drive and path spelling.
    function Add-BundleDirectory([IO.DirectoryInfo]$folder, [string]$prefix) {
        foreach ($file in $folder.EnumerateFiles()) {
            [IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
                $archive, $file.FullName, ($prefix + $file.Name)) | Out-Null
        }
        foreach ($child in $folder.EnumerateDirectories()) {
            Add-BundleDirectory $child ($prefix + $child.Name + '/')
        }
    }
    $archive = [IO.Compression.ZipFile]::Open($portable, [IO.Compression.ZipArchiveMode]::Create)
    try {
        Add-BundleDirectory (Get-Item -LiteralPath $bundle) 'Softneer/'
    } finally { $archive.Dispose() }
    & (Join-Path $root 'installer\build.ps1') -Portable $portable -Output $setup
    Get-FileHash $portable
} finally {
    Remove-Item -LiteralPath $work -Recurse -Force
}
