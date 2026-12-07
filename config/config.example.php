<?php
declare(strict_types=1);

/**
 * ISOSENTINEL Configuration Template (InfinityFree / PHP 8.4 + MySQL)
 *
 * INSTRUCTIONS:
 * 1. Copy this file to `config/config.php` (protected by .htaccess) OR place it one level
 *    above `htdocs` as `isosentinel-config.php` if your hosting account permits parent access.
 * 2. Fill in your InfinityFree MySQL Host, Database Name, Username, and Password from
 *    VistaPanel -> MySQL Databases.
 * 3. Generate a strong random ADMIN_BOOTSTRAP_SECRET (32+ chars) before visiting /admin/setup,
 *    and clear it or leave it set (setup locks permanently after the first admin is created).
 */
return [
    // Application environment: 'production' or 'development'
    'APP_ENV' => 'production',

    // MySQL / MariaDB connection details from InfinityFree VistaPanel
    'DB_HOST' => 'sqlXXX.infinityfree.com',
    'DB_PORT' => 3306,
    'DB_NAME' => 'if0_XXXXXXXX_isosentinel',
    'DB_USER' => 'if0_XXXXXXXX',
    'DB_PASS' => 'REPLACE_WITH_YOUR_MYSQL_PASSWORD',
    'DB_CHARSET' => 'utf8mb4',

    // One-time secret required at /admin/setup before the first administrator is created.
    // Set a strong 32+ character string before first-time setup, e.g. via `openssl rand -hex 24`.
    'ADMIN_BOOTSTRAP_SECRET' => '',

    // PHP Session cookie lifetime (seconds). Default: 7 days.
    'SESSION_TTL_SECONDS' => 60 * 60 * 24 * 7,

    // InfinityFree Compliance & Media Policy:
    // InfinityFree restricts large media/video/file hosting on shared PHP servers.
    // External HTTPS URLs (YouTube, Vimeo, Google Drive, Dropbox, CDN images/PDFs) are ALWAYS enabled.
    // Small image uploads (PNG/JPG/WEBP/GIF <= MAX_IMAGE_UPLOAD_BYTES) can optionally be stored locally:
    'ALLOW_LOCAL_IMAGE_UPLOADS' => true,
    'MAX_IMAGE_UPLOAD_BYTES' => 2 * 1024 * 1024, // 2 MB safe cap for shared hosting

    // Keep false on InfinityFree so videos & large docs use external CDN/Drive/YouTube links instead of filling disk.
    'ALLOW_LOCAL_DOC_UPLOADS' => false,
    'ALLOW_LOCAL_VIDEO_UPLOADS' => false,
];
