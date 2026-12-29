#requires -Version 7.0
[CmdletBinding()]
param(
  [string]$AndroidJar="$env:ANDROID_SDK_ROOT\platforms\android-36\android.jar",
  [string]$Tools="$env:ANDROID_SDK_ROOT\build-tools\36.0.0",
  [string]$JavaHome=$env:JAVA_HOME,
  [string]$Gradle='gradle.bat',
  [switch]$Development,
  [string]$ExpectedSigner='',
  [string]$WebPath=(Join-Path $PSScriptRoot 'web'),
  [string]$Out=(Join-Path $PSScriptRoot 'build/Guanke.apk'),
  [string]$Work=(Join-Path $PSScriptRoot 'build'),
  [string]$KeyDir=(Join-Path $PSScriptRoot 'signing-local')
)
$ErrorActionPreference='Stop'
$PSNativeCommandUseErrorActionPreference=$true
$env:JAVA_HOME=(Resolve-Path -LiteralPath $JavaHome).Path
$Java=Join-Path $env:JAVA_HOME 'bin/java.exe'
$Tools=(Resolve-Path -LiteralPath $Tools).Path
$env:ANDROID_HOME=Split-Path -Parent (Split-Path -Parent (Split-Path -Parent (Resolve-Path -LiteralPath $AndroidJar).Path))
$env:ANDROID_SDK_ROOT=$env:ANDROID_HOME
$Gradle=(Get-Command -Name $Gradle -CommandType Application).Source
$Src=Join-Path $PSScriptRoot 'android/app/src/main'
$Work=$ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Work)
$Out=$ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Out)
$KeyDir=$ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($KeyDir)
$Dir=Join-Path $Work 'inputs'
@($Work,$KeyDir,$Dir,"$Dir/assets/web","$Dir/res/drawable-nodpi","$Dir/res/mipmap-xxxhdpi",(Split-Path $Out)) | ForEach-Object {
 [void][IO.Directory]::CreateDirectory($_)
}
Copy-Item -LiteralPath "$WebPath/icon-512.png" -Destination "$Dir/res/drawable-nodpi/guanke.png"
Copy-Item -LiteralPath "$WebPath/icon-192.png" -Destination "$Dir/res/mipmap-xxxhdpi/ic_launcher.png"
$WebFiles=@(Get-ChildItem -LiteralPath $WebPath -File | Where-Object { $_.Extension -in '.js','.html','.css','.svg','.png','.jpg','.txt','.webmanifest' -and $_.Name -ne 'sw.js'})
Copy-Item -LiteralPath "$PSScriptRoot/bridge/read-school.js","$PSScriptRoot/bridge/open-menu.js","$PSScriptRoot/bridge/school-sync.js","$PSScriptRoot/bridge/locate.js","$PSScriptRoot/bridge/desktop.js" -Destination "$Dir/assets"
Copy-Item -LiteralPath "$PSScriptRoot/android/Kyant-LICENSE.txt" -Destination "$Dir/assets"
$Menu=Get-Content -LiteralPath "$WebPath/services.js" -Raw -Encoding utf8
$Menu=($Menu -split 'window.GKServices=')[-1].Trim().TrimEnd(';')
[void]($Menu | ConvertFrom-Json)
[IO.File]::WriteAllText("$Dir/assets/menus.json",$Menu,[Text.UTF8Encoding]::new($false))
# Turn the bundled, licensed Lucide paths into ordinary Android VectorDrawable
# resources. No runtime SVG renderer or network icon service is necessary.
function ConvertTo-GuankeVectorPath([System.Xml.XmlElement]$Node) {
 switch($Node.LocalName) {
   'path' {return $Node.GetAttribute('d')}
   'line' {return "M$($Node.x1),$($Node.y1) L$($Node.x2),$($Node.y2)"}
   'circle' {
     $r=[double]$Node.r
     return "M$([double]$Node.cx-$r),$($Node.cy) a$r,$r 0 1,0 $(2*$r),0 a$r,$r 0 1,0 $(-2*$r),0 Z"
   }
   'rect' {
     $x=[double]$Node.x; $y=[double]$Node.y
     $w=[double]$Node.width; $h=[double]$Node.height; $r=[double]$Node.rx
     if($r -le 0){return "M$x,$y h$w v$h h$(-$w) Z"}
     return "M$($x+$r),$y h$($w-2*$r) a$r,$r 0 0,1 $r,$r v$($h-2*$r) a$r,$r 0 0,1 $(-$r),$r h$(-$w+2*$r) a$r,$r 0 0,1 $(-$r),$(-$r) v$(-$h+2*$r) a$r,$r 0 0,1 $r,$(-$r) Z"
   }
   default {throw "Unsupported icon element $($Node.LocalName)"}
 }
}
function Write-GuankeVectors([string]$Source,[string]$Folder){
 [void][IO.Directory]::CreateDirectory($Folder)
 $Icons=(((Get-Content -Raw -LiteralPath $Source -Encoding utf8) -split 'window\.GKIcons=')[-1].Trim().TrimEnd(';') | ConvertFrom-Json -AsHashtable)
 foreach($Item in $Icons.GetEnumerator()){
   if($Item.Key -notmatch '^[a-z][a-z0-9-]*$' -or $Item.Value -match '<[!?]'){throw 'Unexpected icon'}
   $Svg=[xml]('<svg>'+$Item.Value+'</svg>')
   $Segments=foreach($Node in $Svg.svg.ChildNodes){
     $Path=ConvertTo-GuankeVectorPath $Node
     if($Path -notmatch '^[Mm][MmLlAaCcVvHhTtQqSsZz0-9., +-]+$'){throw "Bad path in $($Item.Key)"}
     '<path android:fillColor="#00000000" android:strokeColor="#FF000000" android:strokeWidth="1.9" android:strokeLineCap="round" android:strokeLineJoin="round" android:pathData="'+$Path+'"/>'
   }
   $Vector='<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">'+($Segments -join '')+'</vector>'
   $Filename='gk_'+$Item.Key.Replace('-','_')+'.xml'
   [IO.File]::WriteAllText((Join-Path $Folder $Filename),$Vector,[Text.UTF8Encoding]::new($false))
 }
}
Write-GuankeVectors "$WebPath/icons.js" "$Dir/res/drawable"
Copy-Item -LiteralPath $WebFiles.FullName -Destination "$Dir/assets/web" -Force
Copy-Item -LiteralPath "$PSScriptRoot/NOTICE","$PSScriptRoot/LICENSE" -Destination "$Dir/assets" -Force
$Variant=if ($Development) {'Debug'} else {'Release'}
$GradleArgs=@('--project-cache-dir',"$Work/cache",'-p',"$PSScriptRoot/android","-PoutputRoot=$Work","-PguankeInputs=$Dir",'--console','plain','--max-workers','5')
& $Gradle @GradleArgs ":app:assemble$Variant"
$Unsigned=if ($Development) {"$Work/app/outputs/apk/debug/app-debug.apk"}else{"$Work/app/outputs/apk/release/app-release-unsigned.apk"}
if (!(Test-Path -LiteralPath $Unsigned)){throw 'No Android package produced'}
$Keystore=Join-Path $KeyDir 'guanke.p12'
$Protected=Join-Path $KeyDir 'local.xml'
try {
 if((Test-Path -LiteralPath $Keystore) -xor (Test-Path -LiteralPath $Protected)){throw 'Local signing data incomplete. Restore the matching files before building.'}
 if(!(Test-Path -LiteralPath $Keystore)){
  if ($ExpectedSigner) {throw 'Expected signing identity unavailable'}
  $env:GK_LOCAL_PASS=[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(36))
  $pass=ConvertTo-SecureString -String $env:GK_LOCAL_PASS -AsPlainText -Force
  & "$env:JAVA_HOME/bin/keytool.exe" -genkeypair -storetype PKCS12 -alias guanke -keyalg RSA -keysize 3072 -validity 10000 -keystore "$Keystore" -storepass:env GK_LOCAL_PASS -keypass:env GK_LOCAL_PASS -dname "CN=Guanke Personal Build, O=Guanke Local, C=CN"
  $pass | Export-Clixml -LiteralPath $Protected
 }else{
  $pass=Import-Clixml -LiteralPath $Protected
  $env:GK_LOCAL_PASS=[Net.NetworkCredential]::new('local',$pass).Password
 }
 & $Java -jar "$Tools/lib/apksigner.jar" sign --ks "$Keystore" --ks-key-alias guanke --ks-pass env:GK_LOCAL_PASS --key-pass env:GK_LOCAL_PASS --v4-signing-enabled false --out "$Work/signed.apk" $Unsigned
 $verified = & $Java -jar "$Tools/lib/apksigner.jar" verify --verbose --print-certs "$Work/signed.apk"
 if ($ExpectedSigner -and ($ExpectedSigner -notmatch '^[a-fA-F0-9]{64}$' -or ("Signer #1 certificate SHA-256 digest: "+$ExpectedSigner.ToLowerInvariant()) -notin $verified)) {throw 'Signing certificate does not match expected certificate'}
 $verified
 & $Java -jar "$Tools/lib/apksigner.jar" verify "$Work/signed.apk"
 & "$Tools/zipalign.exe" -c -p 4 "$Work/signed.apk"
 $Check=[IO.Compression.ZipFile]::OpenRead("$Work/signed.apk")
 try{
   foreach($entry in $Check.Entries){if($entry.FullName.Contains('\')){throw "Invalid Android ZIP entry $($entry.FullName)"}}
   foreach($key in 'index.html','app.js','app.css','week-image.js','core.js','sheet.js'){
    if(!$Check.GetEntry("assets/web/$key")){throw "Missing asset $key"}
   }
 }finally{$Check.Dispose()}
 Copy-Item -LiteralPath "$Work/signed.apk" -Destination $Out -Force
 Get-FileHash -LiteralPath "$Out" -Algorithm SHA256 | Format-List
}finally{
 Remove-Item Env:GK_LOCAL_PASS -ErrorAction SilentlyContinue
}
