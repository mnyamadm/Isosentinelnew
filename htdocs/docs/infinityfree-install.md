# ISOSENTINEL — InfinityFree Production Installation Guide

This guide walks through deploying the migrated **ISOSENTINEL Cyber Security Academy** bundle (`htdocs/` / `isosentinel-infinityfree-deploy.zip`) onto **InfinityFree Free Hosting** using **PHP 8.4**, **MySQL 8.0 / MariaDB**, and static React SPA assets.

---

## 1. Prerequisites

- An active InfinityFree account and domain/subdomain (for example, `https://isosentinel.rf.gd` or your custom domain).
- Access to **VistaPanel** -> **MySQL Databases** and **phpMyAdmin**.
- FTP client (FileZilla recommended) or the VistaPanel Online File Manager.
- Prepared deployment package: either extract `isosentinel-infinityfree-deploy.zip` locally or upload the contents of `htdocs/`.

---

## 2. Create the MySQL Database in VistaPanel

1. Log in to **VistaPanel** and open **MySQL Databases**.
2. Create a new database (e.g., `if0_XXXXXXX_isosentinel`).
3. Note all four values displayed by InfinityFree:
   - **MySQL Hostname** (for example, `sqlXXX.infinityfree.com` — never `localhost` on InfinityFree)
   - **MySQL Database Name** (`if0_XXXXXXX_isosentinel`)
   - **MySQL Username** (`if0_XXXXXXX`)
   - **MySQL Password** (your VistaPanel/MySQL password)
4. Click **Admin** next to the newly created database to launch **phpMyAdmin**.

---

## 3. Import Schema and Default Seed

1. Inside **phpMyAdmin**, select your new `if0_XXXXXXX_isosentinel` database from the left sidebar.
2. Open the **Import** tab.
3. Choose `database/schema.sql` and click **Go** to create all 21 InnoDB tables, foreign keys, and indexes.
4. Open **Import** again, choose `database/seed.sql`, and click **Go** to populate default `site_settings`, the three core curriculum categories (`Notes`, `Tutorial Videos`, `Tutorial Qns`), and the initial unlocked `bootstrap_config` row.

> **Migrating Existing SQLite Data:** If you have existing content in a local SQLite database (`data/isosentinel.db`), run `php database/sqlite_to_mysql_migrator.php /path/to/isosentinel.db > migrated_data.sql` locally before uploading, then import `migrated_data.sql` in phpMyAdmin after `schema.sql`. See `database/migration-guide.md` for details.

---

## 4. Upload Application Files to `htdocs/`

Upload the contents of `htdocs/` (or the extracted `isosentinel-infinityfree-deploy.zip`) directly into your domain's `htdocs/` directory on InfinityFree.

Verify that hidden dotfiles were uploaded (especially `.htaccess`):
- `htdocs/.htaccess`
- `htdocs/index.html`
- `htdocs/assets/*`
- `htdocs/api/.htaccess`
- `htdocs/api/index.php` and `htdocs/api/{bootstrap,config,database,response,validators}.php`, `htdocs/api/middleware/*`, `htdocs/api/routes/*`
- `htdocs/config/.htaccess` and `htdocs/config/config.example.php`
- `htdocs/database/.htaccess` and `htdocs/database/*`
- `htdocs/uploads/.htaccess`, `htdocs/uploads/cms-media/`, `htdocs/uploads/course-assets/`

Make sure `htdocs/uploads/cms-media/` and `htdocs/uploads/course-assets/` have writable permissions (`0755`).

---

## 5. Create `config/config.php` (Secrets Outside Version Control)

1. In `htdocs/config/`, copy `config.example.php` to `config.php`.
   *(Tip: On InfinityFree accounts where `dirname($_SERVER['DOCUMENT_ROOT'])` is writable, you may optionally place the file one directory above `htdocs/` as `isosentinel-config.php`; `/api/config.php` checks both locations automatically.)*
2. Edit `config/config.php` with your exact VistaPanel MySQL credentials and strong random secrets:
   - `DB_HOST`: your `sqlXXX.infinityfree.com` hostname
   - `DB_PORT`: `3306`
   - `DB_NAME`, `DB_USER`, `DB_PASS`: your VistaPanel MySQL values
   - `ADMIN_BOOTSTRAP_SECRET`: set a long random passphrase (24+ characters) to unlock `/admin/setup` for your first administrator account.
   - `SESSION_COOKIE_SECURE`: set `'auto'` (default) or `true` once HTTPS is active.
   - Keep `ALLOW_LOCAL_VIDEO_UPLOADS => false` and `ALLOW_LOCAL_DOC_UPLOADS => false` for InfinityFree compliance.

Protected folders (`config/`, `database/`) block all HTTP access via `.htaccess`.

---

## 6. Initialize Your First Administrator Account

1. Open `https://yourdomain.com/api/health` in your browser and confirm you see:
   - `"status": "ok"`
   - `"database": "mysql"`
2. Navigate to `https://yourdomain.com/admin/setup`.
3. Enter:
   - Your administrator name, email, and strong password
   - The `ADMIN_BOOTSTRAP_SECRET` from `config/config.php`
4. Submit the form. The backend hashes your password with PHP `password_hash(..., PASSWORD_DEFAULT)` and permanently locks `bootstrap_config` (`locked = 1`) so `/admin/setup` cannot be reused.
5. Sign in at `https://yourdomain.com/admin/login`.

---

## 7. Media & Upload Strategy on InfinityFree

InfinityFree enforces ~10 MB max upload size, 10 MB file size caps, and strict inode/storage limits, and blocks hotlinked heavy video streaming:
- **Small Images (`<= 2 MB`):** PNG, JPG, JPEG, WEBP, GIF can be uploaded directly into `uploads/cms-media/` or `uploads/course-assets/`, or attached via **Add External URL**.
- **Documents (PDF, DOCX, PPTX, XLSX, ZIP):** Upload documents to **Google Drive**, **Dropbox**, **OneDrive**, or a CDN, set share permissions to public/view, and register the HTTPS URL in **Media Library -> Add External URL** (or attach directly in Lesson Docs).
- **Tutorial Videos:** Upload videos to **YouTube** (Public/Unlisted) or **Vimeo** and register via **Manage Videos** or **Add External URL**.

---

## 8. Database Backups on InfinityFree

Because InfinityFree blocks `exec()` / `mysqldump` shell calls and restricts persistent disk archives:
- Open **Admin Dashboard -> Website Settings -> MySQL Database Backups & Export**.
- Click **Export MySQL (.sql)** to stream a live `.sql` backup (`SHOW CREATE TABLE` + `INSERT INTO`) directly to your computer via `/api/admin/backups/export`.

---

## 9. Troubleshooting

| Symptom | Cause | Resolution |
| --- | --- | --- |
| `/api/health` shows `mysql-unconfigured` | Missing `config/config.php` or wrong `DB_HOST` / `DB_PASS` | Verify `htdocs/config/config.php` matches VistaPanel MySQL settings (never `localhost`). |
| Refreshing `/notes/...` or `/admin` gives 404 | Missing `.htaccess` in `htdocs/` | Re-upload hidden `.htaccess` file to `htdocs/.htaccess`. |
| 403 Forbidden on `/api/*` | ModSecurity or missing `api/.htaccess` | Ensure `htdocs/api/.htaccess` is uploaded and routes requests to `index.php`. |
| Login fails to stay signed in over HTTPS | Mixed HTTP/HTTPS or proxy header mismatch | Enable Free SSL / Cloudflare HTTPS and keep `SESSION_COOKIE_SECURE => 'auto'`. |
| Upload rejected with InfinityFree limit notice | File is a document/video or image > 2 MB | Use **Add External URL** for PDFs/DOCX/videos, or compress images under 2 MB. |
