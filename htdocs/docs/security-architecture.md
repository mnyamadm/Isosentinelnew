# ISOSENTINEL — Security Architecture (PHP 8.4 + MySQL)

This document outlines the defense-in-depth controls implemented across the native PHP 8.4 backend (`/api/`), Apache configuration (`.htaccess`), MySQL schema (`/database/schema.sql`), and React frontend (`/src/`).

---

## 1. Database & Injection Protection

- **PDO Native Prepared Statements:** `/api/database.php` configures `PDO::ATTR_EMULATE_PREPARES => false` and `PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION` on `utf8mb4` connections. Every parameterized user input in `/api/routes/*.php` binds strictly via positional `?` placeholders.
- **No Dynamic SQL Identifiers from Input:** Table and column names are hardcoded; sorting and status filters are mapped against strict `match` / `in_array(..., true)` allowlists.
- **Referential Integrity & Transactions:** Foreign keys (`ON DELETE CASCADE` for subtopics/questions/attempts/certificates) and `$pdo->beginTransaction()` / `commit()` / `rollBack()` protect multi-step mutations such as lesson publishing with version snapshots, student deletion, and admin role management.

---

## 2. Authentication, Sessions & Access Control

- **Password Hashing:** All admin and student accounts use PHP `password_hash($password, PASSWORD_DEFAULT)` and `password_verify()`, with automatic `password_needs_rehash()` upgrades on login. No plaintext passwords, hardcoded fallbacks, or default demo users exist.
- **Hardened Session Cookies:** `/api/bootstrap.php` configures `ISOSENTINEL_SID` with `httponly => true`, `samesite => 'Lax'`, `use_strict_mode => true`, `use_only_cookies => true`, and automatic HTTPS detection (`X-Forwarded-Proto` aware) for `secure`.
- **Session Fixation & Privilege Checks:** Successful logins (`admin/login`, `auth/login`, `admin/bootstrap`) regenerate session IDs via `session_regenerate_id(true)`.
  - `iso_require_auth()` verifies both `$_SESSION['admin_uid']` (or student session) and active `accountStatus = 'active'` in MySQL on every protected request.
  - `iso_require_admin()` checks the `admins` table (`status = 'active'`) on every admin request and blocks revoked or suspended staff immediately.
  - Last active admin protection prevents deleting or revoking the final active administrator account.
- **One-Time Admin Bootstrap Lock:** `/api/routes/bootstrap_admin.php` verifies `ADMIN_BOOTSTRAP_SECRET` via `hash_equals()`, verifies `bootstrap_config.locked = 0` inside a database transaction (`FOR UPDATE`), creates the initial administrator, and permanently sets `locked = 1`.

---

## 3. CSRF, Origin & Rate-Limiting Controls

- **Synchronizer CSRF Tokens:** Every state-changing request (`POST`, `PUT`, `PATCH`, `DELETE`) enforces `iso_require_csrf_protection()` (`/api/middleware/csrf.php`):
  - Validates the `X-CSRF-Token` header against `$_SESSION['csrf_token']` using `hash_equals()`.
  - Enforces matching `Origin` / `Referer` host when supplied by browsers.
  - Requires custom `X-Requested-With: ISOSENTINEL` header or CSRF token on mutations.
  - Rotates CSRF tokens on login/bootstrap and exposes `GET /api/csrf` for fresh token initialization.
- **MySQL-Backed Rate Limiting:** `/api/middleware/rate_limit.php` tracks request buckets in the `rate_limits` MySQL table across stateless PHP requests (protecting login endpoints, bootstrap attempts, quiz submissions, and public contact submissions).

---

## 4. XSS, Content Sanitization & Public Data Minimization

- **Server-Side HTML Sanitization:** `iso_sanitize_html_basic()` (`/api/validators.php`) strips `<script>`, `<iframe>` (except trusted `isTrustedVideoEmbedUrl` YouTube/Vimeo/Loom embeds when `iframe` embeds are used), `<object>`, `<embed>`, `<form>`, inline `on*` event attributes, and `javascript:` / `vbscript:` / unsafe `data:` URLs.
- **Client-Side Safe Rendering:** `SafeRichContent.tsx` parses and sanitizes HTML before injecting into the DOM.
- **Answer-Key & Draft Stripping:**
  - Non-admin requests to `/api/assessments` and `/api/assessments/:id` strip `correctAnswer` and `explanation`. Quiz scoring happens exclusively server-side on `POST /api/assessments/:id/submit`.
  - Public lesson, course, video, and search routes only return `status = 'published'` content unless authenticated as an active admin with `?scope=all`.
  - Certificate verification (`/api/certificates/verify/:code`) returns minimal public fields (`valid`, `certificateCode`, `studentName`, `courseTitle`, `issuedAt`, `issuerTitle`, `status`) without leaking emails or account identifiers.

---

## 5. Upload Security & Apache Hardening

- **Apache `.htaccess` Protections:**
  - Root `/.htaccess` enforces SPA fallback while rejecting direct HTTP requests to `.env`, `.sql`, `.log`, `.ini`, and dotfiles (`.git`, etc.).
  - `/config/.htaccess` and `/database/.htaccess` deny all HTTP requests (`Require all denied` / `Deny from all`).
  - `/uploads/.htaccess` disables PHP engine execution (`php_flag engine off`, `SetHandler default-handler`) and restricts dangerous script extensions (`.php`, `.phtml`, `.phar`, `.svg`, `.html`, `.js`, etc.).
- **Upload Magic-Byte Verification:** Uploaded images (`<= 2 MB`, `.png`/`.jpg`/`.jpeg`/`.webp`/`.gif`) are checked with `is_uploaded_file()` and `getimagesize()` (`iso_verify_image_signature`), renamed safely with non-guessable ID prefixes, and stored cleanly under `/uploads/cms-media/` or `/uploads/course-assets/`.
- **External Media URL Allowlisting:** `iso_is_safe_http_url()` permits only `http://`, `https://`, or safe relative `/uploads/` paths while rejecting `javascript:`, `data:`, and file scheme URLs.
