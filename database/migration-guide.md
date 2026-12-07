# ISOSENTINEL — SQLite to MySQL Migration Guide

This guide explains how to migrate an existing local `isosentinel.db` (SQLite) dataset to the MySQL 8.0 / MariaDB database used on InfinityFree.

## 1. Non-Destructive Import Guarantee
- `database/schema.sql` uses `CREATE TABLE IF NOT EXISTS` and never drops tables.
- `database/seed.sql` uses `INSERT IGNORE INTO` and never overwrites existing settings or categories.
- `database/sqlite_to_mysql_migrator.php` emits `INSERT IGNORE INTO` by default so existing rows in MySQL are preserved. Overwriting requires passing `--overwrite` explicitly.

## 2. Export Existing SQLite Records
If you have an existing `./data/isosentinel.db` with lessons, categories, subtopics, assessments, and certificates:

```bash
php database/sqlite_to_mysql_migrator.php ./data/isosentinel.db ./database/migrated_data.sql
```

## 3. Import Into InfinityFree MySQL (phpMyAdmin)
1. Open **VistaPanel -> phpMyAdmin** and select your MySQL database (`if0_XXXXXXXX_isosentinel`).
2. Import **`database/schema.sql`** first.
3. Import **`database/seed.sql`** second (safe defaults).
4. If you exported existing content, import **`database/migrated_data.sql`** third.

## 4. Administrator Password Compatibility Note
- The legacy Node.js backend hashed passwords with Node `scrypt` (`salt:hex`).
- The PHP 8.4 backend uses PHP's standard `password_hash(..., PASSWORD_DEFAULT)` (`bcrypt`/`argon2`).
- After importing a legacy SQLite `users` row into MySQL:
  - Option A (Recommended): If no admin has been provisioned on MySQL yet, run `/admin/setup` once with your `ADMIN_BOOTSTRAP_SECRET` from `config/config.php`.
  - Option B (phpMyAdmin SQL): Reset a migrated admin's password hash in `users` using a PHP-generated `password_hash()` value (or run `php database/create_admin.php email "Full Name" "NewStrongPass"` before importing).

## 5. Media & Video Files from Legacy `/uploads/`
- InfinityFree shared hosting enforces file-size caps (~10 MB) and prohibits video/file-hosting archives.
- Upload small images (`<= 2 MB`) to `/uploads/cms-media/`, or host videos on YouTube/Vimeo and large PDFs/documents on Google Drive/Dropbox/OneDrive or CDN, then attach them via **Add External URL** inside the Media Library, Documents Vault, or Tutorial Videos manager.
