# Windows PowerShell 5.1 + .NET Framework 4.8, no external packages.
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$Portable,
    [Parameter(Mandatory = $true)][string]$Output
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$source = (Resolve-Path -LiteralPath $Portable).ProviderPath
$dest = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Output)
if ((Test-Path -LiteralPath $dest) -or [IO.Path]::GetExtension($dest) -ne '.exe') {
    throw 'Specify a new .exe target.'
}
$compiler = Join-Path $env:SystemRoot 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$dir = Join-Path $env:TEMP ('SoftneerBuild-' + [Guid]::NewGuid().ToString('N'))
[IO.Directory]::CreateDirectory($dir) | Out-Null
try {
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'Setup.cs') -Destination $dir
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'setup.manifest') -Destination $dir
    Copy-Item -LiteralPath $source -Destination (Join-Path $dir 'Portable.zip')
    Push-Location -LiteralPath $dir
    try {
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        $archive = [IO.Compression.ZipFile]::OpenRead((Join-Path $dir 'Portable.zip'))
        try {
            foreach ($f in @('Softneer.exe','resources/app/package.json','resources/app/index.html','resources/app/desktop/main.cjs')) {
                if (!$archive.GetEntry("Softneer/$f")) { throw "Required file not found: $f" }
            }
            if ($archive.Entries.FullName -match '^Softneer/SoftneerData(/|$)') {throw 'Do not bundle user data.'}
            $reader = [IO.StreamReader]::new($archive.GetEntry('Softneer/resources/app/package.json').Open())
            try {
                $app = $reader.ReadToEnd() | ConvertFrom-Json
                if ($app.name -ne 'softneer' -or $app.version -ne '0.7.0') {throw 'Expected Softneer 0.7.0.'}
            } finally { $reader.Dispose() }
        } finally { $archive.Dispose() }
        $options = @('/nologo','/target:winexe','/platform:x64','/optimize+','/codepage:65001','/win32manifest:setup.manifest',
            '/r:System.IO.Compression.dll','/r:System.Windows.Forms.dll','/r:System.Drawing.dll','/r:Microsoft.CSharp.dll')
        & $compiler @options '/define:REMOVE' '/out:Uninstall.exe' 'Setup.cs'
        if ($LASTEXITCODE -ne 0) {throw 'Uninstaller compilation failed.'}
        & $compiler @options '/resource:Uninstall.exe,Uninstall.exe' '/resource:Portable.zip,Portable.zip' '/out:SoftneerSetup.exe' 'Setup.cs'
        if ($LASTEXITCODE -ne 0) {throw 'Setup compilation failed.'}
        [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($dest)) | Out-Null
        [IO.File]::Copy((Join-Path $dir 'SoftneerSetup.exe'), $dest, $false)
    } finally {Pop-Location}
} finally {
    Remove-Item -LiteralPath $dir -Recurse -Force
}
Get-FileHash -LiteralPath $dest -Algorithm SHA256
