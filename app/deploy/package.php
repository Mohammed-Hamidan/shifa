<?php

if (PHP_SAPI !== 'cli') {
    exit(1);
}
chdir(dirname(__DIR__));
if (! is_file('public/build/manifest.json')) {
    throw new RuntimeException('Build the web client first.');
}
$zip = new ZipArchive;
$folder = dirname(getcwd()).'/Releases';
if (! is_dir($folder)) {
    mkdir($folder, 0700);
}
$target = $folder.'/SHIFA-Preview-'.date('Ymd-His').'.zip';
if ($zip->open($target, ZipArchive::CREATE | ZipArchive::EXCL) !== true) {
    throw new RuntimeException('Archive could not be created.');
}
$entries = ['artisan', 'composer.json', 'composer.lock', 'package.json', 'package-lock.json', 'README.md', 'bootstrap/app.php', 'bootstrap/providers.php', 'public/.htaccess', 'public/favicon.ico', 'public/index.php', 'public/robots.txt', 'deploy/init.php', 'deploy/INSTALL.md', 'scripts/render-report.mjs'];
$entries = array_merge($entries,['public/sw.js','public/manifest.webmanifest','public/shifa.svg']);
foreach (['app', 'config', 'database/migrations', 'database/seeders', 'database/factories', 'resources/views', 'resources/css', 'routes', 'public/build'] as $path) {
    foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($path, FilesystemIterator::SKIP_DOTS)) as $f) {
        if ($f->isLink() || ! $f->isFile()) {
            throw new RuntimeException('Invalid release file.');
        }
        if (preg_match('/\.(php|css|js|woff2|json)$/D', $f->getFilename())) {
            $entries[] = str_replace('\\', '/', $f->getPathname());
        }
    }
}
foreach ($entries as $file) {
    if (! is_file($file) || is_link($file) || ! $zip->addFile($file, $file)) {
        throw new RuntimeException('Missing release input '.$file);
    }
}
if (! $zip->close()) {
    throw new RuntimeException('Failed to write archive.');
}
echo $target.PHP_EOL.hash_file('sha256', $target).PHP_EOL;
