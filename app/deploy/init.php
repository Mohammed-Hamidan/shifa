<?php

// Initialize only an unpacked release, before its first migration.
if (PHP_SAPI !== 'cli') {
    exit(1);
}
chdir(dirname(__DIR__));
$origin = rtrim($argv[1] ?? '', '/');
$host = parse_url($origin, PHP_URL_HOST);
$secure = str_starts_with($origin, 'https://');
if (! filter_var($origin, FILTER_VALIDATE_URL) || ! $host || ! preg_match('~^(https?)://[A-Za-z0-9.-]+(?::[1-9][0-9]{0,4})?$~D', $origin) || (! $secure && ! in_array($host, ['127.0.0.1', 'localhost'], true))) {
    throw new RuntimeException('Supply the exact HTTPS origin or an HTTP loopback URL.');
}
if (file_exists('.env') || file_exists('database/database.sqlite') || file_exists('bootstrap/cache/config.php')) {
    throw new RuntimeException('Existing configuration or data detected. Use a fresh release for first setup only.');
}
umask(0077);
foreach (['bootstrap/cache', 'storage/app/private', 'storage/app/public', 'storage/framework/cache/data', 'storage/framework/sessions', 'storage/framework/views', 'storage/logs'] as $dir) {
    if (! is_dir($dir) && ! mkdir($dir, 0700, true)) {
        throw new RuntimeException('Cannot create runtime directories.');
    }
}
$key = base64_encode(random_bytes(32));
$cookie = 'shifa_'.bin2hex(random_bytes(6));
$flag = $secure ? 'true' : 'false';
$config = <<<ENV
APP_NAME=SHIFA
APP_ENV=staging
SHIFA_PRIVATE_PREVIEW=true
APP_KEY=base64:$key
APP_DEBUG=false
APP_URL=$origin
LOG_CHANNEL=daily
LOG_LEVEL=warning
DB_CONNECTION=sqlite
SESSION_DRIVER=database
SESSION_COOKIE=$cookie
SESSION_LIFETIME=30
SESSION_EXPIRE_ON_CLOSE=true
SESSION_HTTP_ONLY=true
SESSION_SECURE_COOKIE=$flag
SESSION_ENCRYPT=true
SESSION_SAME_SITE=lax
CACHE_STORE=database
QUEUE_CONNECTION=sync
MAIL_MAILER=array
BROADCAST_CONNECTION=null
ENV;
$fp = fopen('.env', 'xb');
if (! $fp || fwrite($fp, $config) !== strlen($config)) {
    throw new RuntimeException('Unable to write preview configuration.');
}
fclose($fp);
fclose(fopen('database/database.sqlite', 'xb'));
echo "Initialized private preview for $origin\n";
