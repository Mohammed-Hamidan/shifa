# SHIFA | شفاء

Bilingual Laravel and React workspace for synthetic healthcare trials.

- [Development and testing](app/README.md)
- [Isolated preview installation](app/deploy/INSTALL.md)
- [Windows preview and Cloudflare Tunnel](Releases/Cloudflare.md)
- [Project documents](Documentation/) and [interface studies](Prototype/)

Run Composer, npm and Artisan from `app/`. Keep real records, runtime files and
access credentials outside version control. Never publish the development server.
The preview uses its own SQLite database and accounts. GitHub runs checks on
pushes and pull requests. A push does not update a running preview.
