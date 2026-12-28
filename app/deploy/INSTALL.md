# SHIFA private preview

Use this package only for a restricted training environment with synthetic records. It contains compiled assets and locked dependency manifests. The parent project README describes development. Follow this file for staging.

## Fresh installation

Use an empty private directory accessible to the deployment account. Use PHP 8.4 with SQLite, fileinfo, mbstring, DOM and the extensions required by Composer. Install Composer 2, Node 22.12+ or 24 and Chrome for PDF rendering. Use a non-root identity that can launch sandboxed Chrome. The origin must be exactly the one users will open. For a same-device test use http://127.0.0.1:8130 instead of the example domain.

```sh
php deploy/init.php https://preview.example.org
composer install --no-dev --no-interaction --prefer-dist --optimize-autoloader
npm ci --omit=dev --ignore-scripts --no-audit --no-fund
php artisan migrate --force
php artisan shifa:initialize-preview
php artisan config:cache
php artisan view:cache
```

Move the initial passwords from storage/initial-access.txt into a password manager, then remove the file. Share accounts individually only with authorized testers. Initialization refuses a populated database. Never use the development .env, a copied development database or the demo sign-in endpoint.

## Serving the application

For a local test run `php artisan serve --host=127.0.0.1 --port=8130`. For a private server restrict access to the intended network and terminate TLS on the web server. Use PHP-FPM and serve only public/. Route nonexistent paths to public/index.php. Set HTTPS on in FastCGI for TLS requests and preserve the original host. Use a valid certificate and redirect plain HTTP before PHP. No forwarded headers are trusted. Allow runtime writes to storage, bootstrap/cache and the SQLite directory only. Never expose the project directory as the web root.

Run `php artisan schedule:run` once a minute from the installation directory for scheduled follow-ups. The preview uses synchronous jobs. Set REPORT_NODE to the absolute Node executable if needed before caching configuration. Verify /up, /login, a password sign-in, logout and an authorized report export. POST /demo must not log anyone in. Verify wrong-host and insecure remote access are blocked.

## Updates and rollback

Keep the previous release. Stop scheduled tasks and writes. Make a consistent backup of the SQLite database with its journal files, the .env and private storage. Restore these into the new private directory with the same APP_KEY. Install dependencies, migrate and rebuild caches. Skip both initialization steps on updates. Verify access before switching traffic. To roll back, stop writes and restore the matching release, database and configuration together.

This release has no clinical production approval. It requires independent review of identity, consent, access controls, retention, file scanning, recovery and clinical workflows before any real patient use. Offline navigation displays a reconnect page. No health records or pending forms are stored by the service worker. SMS and external push are disabled.
