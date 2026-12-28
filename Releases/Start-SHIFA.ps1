param([switch]$ConnectTunnel,[switch]$WindowPrompt)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../PrivatePreview')).Path
$php = "$HOME/.config/herd/bin/php84"
$nginx = "$env:ProgramFiles/Herd/resources/app.asar.unpacked/resources/bin/nginx/nginx.exe"
$run = Join-Path $root 'gateway'
$public = (Join-Path $root 'public').Replace('\','/')
$utf8 = [Text.UTF8Encoding]::new($false)
foreach ($folder in @('logs','temp')) {
    New-Item -Path (Join-Path $run $folder) -ItemType Directory -Force | Out-Null
}
function Get-ShifaListener([int]$Port) {
    [Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners() | Where-Object { $_.Port -eq $Port }
}
if (!(Get-ShifaListener 8130)) {
    Start-Process -WindowStyle Hidden -WorkingDirectory $public -FilePath "$php/php.exe" -ArgumentList '-S','127.0.0.1:8130','../vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php' -RedirectStandardError "$root/storage/logs/preview-server.log" -RedirectStandardOutput "$root/storage/logs/preview-out.log"
}
if (!(Get-ShifaListener 8131)) {
    if (Get-ShifaListener 9131) { throw 'FastCGI port already in use' }
    $conf = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'shifa-nginx.conf')).Replace('__PUBLIC__',$public)
    [IO.File]::WriteAllText("$run/nginx.conf",$conf,$utf8)
    $check=Start-Process -WindowStyle Hidden -Wait -PassThru -WorkingDirectory $run -FilePath $nginx -ArgumentList '-t','-c','nginx.conf' -RedirectStandardError "$run/logs/config-test.log"
    if($check.ExitCode){throw 'Check gateway/logs/config-test.log'}
    $env:PHP_FCGI_MAX_REQUESTS='0'
    $env:APP_CONFIG_CACHE='bootstrap/cache/tunnel.php'
    $env:APP_URL='https://shifa.com.ly'
    $env:SESSION_SECURE_COOKIE='true'
    Start-Process -WindowStyle Hidden -WorkingDirectory $root -FilePath "$php/php-cgi.exe" -ArgumentList '-b','127.0.0.1:9131' -RedirectStandardError "$run/logs/php.log"
    Start-Process -WindowStyle Hidden -WorkingDirectory $run -FilePath $nginx -ArgumentList '-c','nginx.conf'
    Start-Sleep -Seconds 2
}
$check = curl.exe --silent --show-error --max-time 15 -o NUL -w "%{http_code}" -H "Host: shifa.com.ly" -H "X-Forwarded-Proto: https" -H "CF-Connecting-IP: 192.0.2.1" http://127.0.0.1:8131/login
if($check -ne '200'){throw "Origin returned $check. No tunnel started."}
Write-Host 'Local preview http://127.0.0.1:8130/login'
Write-Host 'Tunnel origin is ready at http://127.0.0.1:8131 for shifa.com.ly'
if($ConnectTunnel){
    $client="$root/tools/cloudflared.exe"
    if((Get-FileHash -LiteralPath $client -Algorithm SHA256).Hash -ne '6957105acaf646bd45a85f651057bde93738a7124dc41d6324f8abfe530a7264'){throw 'Unexpected connector binary'}
    if($WindowPrompt){
        Add-Type -AssemblyName System.Windows.Forms
        $form=New-Object Windows.Forms.Form
        $form.Text='SHIFA | Cloudflare Tunnel'
        $form.Width=510
        $form.Height=180
        $form.StartPosition='CenterScreen'
        $label=New-Object Windows.Forms.Label
        $label.SetBounds(14,12,460,25)
        $label.Text='Paste the Windows tunnel command for SHIFA (shifa.com.ly)'
        $inputBox=New-Object Windows.Forms.TextBox
        $inputBox.UseSystemPasswordChar=$true
        $inputBox.SetBounds(14,42,460,30)
        $connect=New-Object Windows.Forms.Button
        $connect.Text='Connect'
        $connect.SetBounds(350,85,120,32)
        $connect.DialogResult='OK'
        $form.Controls.AddRange(@($label,$inputBox,$connect))
        $form.AcceptButton=$connect
        try{
            if($form.ShowDialog() -ne 'OK'){return}
            $secret=ConvertTo-SecureString -String $inputBox.Text -AsPlainText -Force
        }finally{$inputBox.Clear();$form.Dispose()}
    }else{
        $secret=Read-Host 'Paste the tunnel token or Windows cloudflared service install command (hidden)' -AsSecureString
    }
    $pointer=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
    try{
        # Extract only the token. Never execute the copied command or install a service.
        $entry=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer).Trim()
        if($entry -notmatch '^(?:cloudflared(?:\.exe)?[ \t]+service[ \t]+install[ \t]+)?([A-Za-z0-9+/=_-]{32,})$'){throw 'Expected a tunnel token or a Windows cloudflared service install command'}
        $env:TUNNEL_TOKEN=$Matches[1]
        $entry=$null
        $Matches=$null
        & $client tunnel --no-autoupdate run
    }finally{
        $entry=$null
        $Matches=$null
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
        Remove-Item Env:TUNNEL_TOKEN -ErrorAction SilentlyContinue
        $secret.Dispose()
    }
}
