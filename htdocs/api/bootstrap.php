<?php
declare(strict_types=1);

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/response.php';
require_once __DIR__ . '/validators.php';
require_once __DIR__ . '/middleware/csrf.php';
require_once __DIR__ . '/middleware/rate_limit.php';
require_once __DIR__ . '/middleware/authentication.php';
require_once __DIR__ . '/middleware/admin.php';

function iso_detect_https(): bool
{
    if (!empty($_SERVER['HTTPS']) && strtolower((string)$_SERVER['HTTPS']) !== 'off') {
        return true;
    }
    if (strtolower((string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https') {
        return true;
    }
    $cfVisitor = (string)($_SERVER['HTTP_CF_VISITOR'] ?? '');
    if ($cfVisitor !== '' && str_contains(strtolower($cfVisitor), 'https')) {
        return true;
    }
    return ((int)($_SERVER['SERVER_PORT'] ?? 80) === 443);
}

function iso_bootstrap(): void
{
    // Security headers on all API responses
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: SAMEORIGIN');
    header('Referrer-Policy: strict-origin-when-cross-origin');

    // Global JSON exception handler (never leak DB credentials or stack traces in production)
    set_exception_handler(static function (Throwable $e): never {
        $status = 500;
        $message = iso_is_production()
            ? 'An unexpected server error occurred. Please check configuration and database connectivity.'
            : $e->getMessage();
        iso_error($message, $status);
    });

    if (session_status() !== PHP_SESSION_ACTIVE) {
        $isHttps = iso_detect_https();
        $ttl = max(300, (int)iso_config('SESSION_TTL_SECONDS', 60 * 60 * 24 * 7));
        session_name('ISOSENTINEL_SID');
        session_set_cookie_params([
            'lifetime' => $ttl,
            'path' => '/',
            'domain' => '',
            'secure' => $isHttps,
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
        ini_set('session.use_strict_mode', '1');
        ini_set('session.use_only_cookies', '1');
        session_start();
    }

    if (empty($_SESSION['csrf_token']) || !is_string($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
}
