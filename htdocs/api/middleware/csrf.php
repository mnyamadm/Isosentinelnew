<?php
declare(strict_types=1);

function iso_get_csrf_token(): string
{
    if (empty($_SESSION['csrf_token']) || !is_string($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

function iso_rotate_csrf_token(): string
{
    $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    return $_SESSION['csrf_token'];
}

function iso_same_origin_check(): bool
{
    $host = strtolower(trim(explode(',', (string)($_SERVER['HTTP_X_FORWARDED_HOST'] ?? $_SERVER['HTTP_HOST'] ?? ''))[0]));
    $origin = (string)($_SERVER['HTTP_ORIGIN'] ?? '');
    if ($origin !== '' && $host !== '') {
        $originHost = strtolower((string)(parse_url($origin, PHP_URL_HOST) ?? ''));
        $originPort = parse_url($origin, PHP_URL_PORT);
        $fullOrigin = $originPort ? ($originHost . ':' . $originPort) : $originHost;
        return $fullOrigin === $host || $originHost === explode(':', $host)[0];
    }
    $xrw = (string)($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '');
    if ($xrw === 'ISOSENTINEL') {
        return true;
    }
    $referer = (string)($_SERVER['HTTP_REFERER'] ?? '');
    if ($referer !== '' && $host !== '') {
        $refHost = strtolower((string)(parse_url($referer, PHP_URL_HOST) ?? ''));
        return $refHost === explode(':', $host)[0];
    }
    return false;
}

/**
 * Enforces CSRF verification on mutating requests.
 * When an authenticated admin session is active, an exact X-CSRF-Token match is mandatory.
 */
function iso_require_csrf_protection(): void
{
    $method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
    if (!in_array($method, ['POST', 'PUT', 'PATCH', 'DELETE'], true)) {
        return;
    }

    if (!iso_same_origin_check()) {
        iso_error('Request failed origin/CSRF validation.', 403);
    }

    $provided = (string)($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '');
    $expected = iso_get_csrf_token();

    if (!empty($_SESSION['admin_uid'])) {
        if ($provided === '' || !hash_equals($expected, $provided)) {
            iso_error('Invalid or missing CSRF security token. Refresh the page and retry.', 403);
        }
    } elseif ($provided !== '' && !hash_equals($expected, $provided)) {
        iso_error('CSRF token mismatch.', 403);
    }
}
