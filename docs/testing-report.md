# ISOSENTINEL — Migration & Verification Report

## 1. Environment Scope

This migration was completed inside the AI Studio Linux workspace (`/app/applet`) containing **Node.js v22**, **npm**, **TypeScript**, **Vite**, and **Python 3.11**.

**Binaries absent in this workspace:** `php` and `mysql` are **not installed** in the build container (`which php` / `which mysql` both returned empty). Because of that environment boundary:
- **Verified in container:** TypeScript type checking, React/Vite production compilation, frontend static checks, PHP/Apache/MySQL file inventory completeness, absence of Node.js/SQLite/secrets from `htdocs/` and `isosentinel-infinityfree-deploy.zip`, and AI Studio Node preview server health.
- **Not executed in container (requires InfinityFree / PHP 8.4 + MySQL host):** `php -l` syntax parsing, importing `schema.sql` / `seed.sql` into MySQL 8.0 / MariaDB, live PDO query execution, PHP session cookie issuance, and VistaPanel Apache `.htaccess` rewrite execution.

---

## 2. Container-Verified Checks

| Check | Outcome | Notes |
| --- | --- | --- |
| `npx tsc --noEmit` | Passed | Verified zero TypeScript type errors across updated frontend (`src/`), CSRF handling, external media picker, and MySQL backup export client. |
| `npm run build` | Passed | Built production static SPA into `dist/` with Vite. |
| `npm run lint` / `compile_applet` | Passed | Verified clean compilation and lint hygiene across project modules. |
| `htdocs/` clean-bundle audit | Passed | Verified `htdocs/` contains only `index.html`, `assets/`, `.htaccess`, `api/`, `config/config.example.php`, `database/`, `uploads/`, and `docs/` — zero `node_modules`, `.ts`/`.tsx`, `.db`, `.env`, `server/`, or hardcoded secrets. |
| `isosentinel-infinityfree-deploy.zip` audit | Passed | Verified ZIP integrity via Python `zipfile.ZipFile.testzip()` and confirmed hidden `.htaccess` files and all PHP/SQL/asset entries are included cleanly. |

---

## 3. Preserved Application Surface

- **Public Routes (9):** `/`, `/notes`, `/notes/:id`, `/videos`, `/quizzes`, `/quizzes/:id`, `/verify-certificate`, `/dashboard`, `/contact`
- **Admin Routes (4):** `/admin`, `/admin/login`, `/admin/setup`, `/admin/studio`
- **Admin Dashboard CMS Modules:** All 17 modules preserved (`Dashboard`, `Topic Studio`, `Manage Lessons`, `Manage Categories`, `Manage Courses`, `Manage Videos`, `Assessments`, `Manage Documents`, `Media Library`, `Analytics`, `Notifications`, `Students`, `Certificates`, `Contact Inbox`, `Activity Logs`, `Website Settings`, `Users & Access`) with original ISOSENTINEL design, colors, typography, and layout intact.

---

## 4. Post-Deployment Verification Checklist (Run on InfinityFree)

After uploading `htdocs/` and importing `database/schema.sql` + `database/seed.sql`, verify the following on your live domain:

1. **API Health & MySQL Connection:** Open `https://yourdomain.com/api/health` and confirm HTTP 200 JSON with `"status":"ok"` and `"database":"mysql"`.
2. **Apache Security Rules:**
   - Visit `https://yourdomain.com/config/config.php` -> confirm HTTP 403 Forbidden.
   - Visit `https://yourdomain.com/database/schema.sql` -> confirm HTTP 403 Forbidden.
   - Visit `https://yourdomain.com/notes` and refresh the page -> confirm React SPA loads without HTTP 404.
3. **One-Time Admin Setup:** Visit `https://yourdomain.com/admin/setup`, enter your `ADMIN_BOOTSTRAP_SECRET` from `config/config.php`, create the first admin account, and confirm revisiting `/admin/setup` shows setup locked.
4. **Admin Login & CSRF Flow:** Sign in at `/admin/login`, verify `/api/auth/session` returns your profile + `csrfToken`, and confirm creating/updating a category or topic persists across page reloads.
5. **External Media & Small Image Upload:**
   - Add an external Google Drive PDF URL and YouTube video URL in **Media Library -> Add External URL**.
   - Upload a small `< 2 MB` PNG/JPG image into **Media Library** and insert it inline inside **Topic Studio**.
6. **Public Learning & Quiz Grading:** Publish a lesson and quiz in Admin, open them publicly without logging in, verify quiz answers are absent from public `GET /api/assessments` payloads, submit a passing quiz, and verify the issued certificate code on `/verify-certificate`.
7. **Live MySQL `.sql` Export:** Click **Export MySQL (.sql)** under **Website Settings -> MySQL Database Backups & Export** and verify a complete `.sql` dump downloads cleanly.
