param([switch]$Unsigned, [switch]$OnlineDependencies)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
$sdk=$env:ANDROID_HOME
if(!$sdk){$sdk=Join-Path $env:USERPROFILE 'AndroidSdk'}
if(!(Test-Path -LiteralPath (Join-Path $sdk 'platforms\android-35\android.jar'))){throw 'Android SDK 35 not found'}
$env:ANDROID_HOME=$sdk
$env:ANDROID_SDK_ROOT=$sdk
$stage=Join-Path $PSScriptRoot 'out\adaptive-release'
$config=Join-Path $PSScriptRoot 'android-fold'
$stageSrc=Join-Path $stage 'app\src\main\java\app\shaderoutes'
New-Item -ItemType Directory -Force -Path $stageSrc|Out-Null
foreach($f in @('settings.gradle','gradle.properties')){
  Copy-Item -LiteralPath (Join-Path $config $f) -Destination (Join-Path $stage $f)
}
Copy-Item -LiteralPath (Join-Path $config 'app\build.gradle') -Destination (Join-Path $stage 'app\build.gradle')
Set-Content -LiteralPath (Join-Path $stage 'app\src\main\AndroidManifest.xml') -Value '<manifest/>' -Encoding utf8
foreach($f in @('FoldPostureBridge.java','FoldPostureGeometry.java')){
  Copy-Item -LiteralPath (Join-Path $config "java\$f") -Destination (Join-Path $stageSrc $f)
}
function OK($label){if($LASTEXITCODE){throw "$label failed: $LASTEXITCODE"}}
python (Join-Path $config 'stage-native.py') $stage; OK 'Generate Android sources and offline assets'
$gradle=$env:SHADE_GRADLE_WRAPPER
if(!$gradle){
  $wrapper=Join-Path $PSScriptRoot 'gradlew.bat'
  $installed=Get-Command gradle -ErrorAction SilentlyContinue
  if(Test-Path -LiteralPath $wrapper){$gradle=$wrapper}
  elseif($installed){$gradle=$installed.Source}
}
if(!$gradle -or !(Test-Path -LiteralPath $gradle)){throw 'Install Gradle 8.11.1 or set SHADE_GRADLE_WRAPPER to its executable/wrapper'}
[xml]$canonical=Get-Content -LiteralPath 'AndroidManifest.xml' -Raw -Encoding utf8
$ns='http://schemas.android.com/apk/res/android'
$version=$canonical.DocumentElement.GetAttribute('versionName',$ns)
$code=$canonical.DocumentElement.GetAttribute('versionCode',$ns)
if($OnlineDependencies){
  & $gradle --no-daemon --max-workers=2 -p $stage "-PshadeProofVersion=$version" "-PshadeProofCode=$code" ':app:assembleCanvasRelease' ':app:assembleGlRelease'
}else{
  & $gradle --offline --no-daemon --max-workers=2 -p $stage "-PshadeProofVersion=$version" "-PshadeProofCode=$code" ':app:assembleCanvasRelease' ':app:assembleGlRelease'
}
OK 'Android compile'
$bt=Join-Path $sdk 'build-tools\35.0.0'
$signer=Join-Path $bt 'apksigner.bat'
$aapt=Join-Path $bt 'aapt.exe'
foreach($flavor in @('canvas','gl')){
  $isGL=$flavor -eq 'gl'
  $tail=if($isGL){'-GL'}else{''}
  $slot=if($isGL){'-gl'}else{''}
  $cert=if($isGL){'4649e62d036c0559f1ca124890cdc16d064ffe5c36ecbfefbbe823ebe7d3c352'}else{'4df9f742d3b10b58432ca67b0d5686ec9247c609a281446dcdd384772583ecd8'}
  $manifestPath=if($isGL){'AndroidManifest.gl.xml'}else{'AndroidManifest.xml'}
  $namespace='http://schemas.android.com/apk/res/android'
  [xml]$manifest=Get-Content -LiteralPath $manifestPath -Raw -Encoding utf8
  $version=$manifest.DocumentElement.GetAttribute('versionName',$namespace)
  $code=$manifest.DocumentElement.GetAttribute('versionCode',$namespace)
  $package=$manifest.DocumentElement.GetAttribute('package')
  if($version -notmatch '^\d+\.\d+\.\d+$' -or $code -notmatch '^\d+$'){throw 'Manifest version not recognized'}
  $fork=Join-Path $stage "app\build\outputs\apk\$flavor\release\app-$flavor-release-unsigned.apk"
  $temp=Join-Path $stage "aligned$tail.apk"
  $dest=Join-Path $stage "ShadeRoutes-$version$tail.apk"
  $ks=Join-Path $PSScriptRoot "out\local-debug$slot.keystore"
  if($Unsigned){
    $unsignedPath=Join-Path $stage "ShadeRoutes-$version$tail-unsigned.apk"
    & (Join-Path $bt 'zipalign.exe') -f -p 4 $fork $unsignedPath; OK 'Align unsigned APK'
    Write-Output ("Unsigned: "+$unsignedPath)
    Get-FileHash -LiteralPath $unsignedPath | Select-Object Hash,Path
    continue
  }
  if(!(Test-Path -LiteralPath $ks)){throw "Original signing key missing: $slot. Use -Unsigned for a public source build."}
  if(!$env:SHADE_SIGNING_PASSWORD){throw 'Set SHADE_SIGNING_PASSWORD for a signed release, or use -Unsigned.'}
  & (Join-Path $bt 'zipalign.exe') -f -p 4 $fork $temp; OK 'Align'
  & $signer sign --ks $ks --ks-key-alias "debug$slot" --ks-pass env:SHADE_SIGNING_PASSWORD --key-pass env:SHADE_SIGNING_PASSWORD --out $dest $temp; OK 'Sign'
  $st=& $signer verify --verbose --print-certs $dest; OK 'Verify signature'
  if(!($st -match [regex]::Escape($cert))){throw "Signing identity changed for $package"}
  $info=& $aapt dump badging $dest; OK 'Read manifest'
  $line=($info | Select-String "^package: name='$([regex]::Escape($package))' versionCode='$code' versionName='$([regex]::Escape($version))'").Line
  if(!$line){throw "Version or package mismatch: $flavor"}
  if(!($info -match "^launchable-activity: name='app\.shaderoutes\.MainActivity'")){throw "Launcher unavailable: $flavor"}
  if($env:SHADE_PROMOTE -eq '1'){Copy-Item -LiteralPath $dest -Destination (Join-Path $PSScriptRoot "out\ShadeRoutes-$version$tail.apk")}
  Write-Output ("Verified "+$line)
  Get-FileHash -LiteralPath $dest | Select-Object Hash,Path
}

