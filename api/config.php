<?php
declare(strict_types=1);

/**
 * Configuration loader.
 * Lookup order:
 *   1. Parent directory outside web root: dirname(__DIR__, 2) . '/isosentinel-config.php'
 *   2. Protected /config/config.php inside deployment root
 */
function iso_load_config(): array
{
    static $cached = null;
    if ($cached !== null) {
        return $cached;
    }

    $candidates = [
        dirname(__DIR__, 2) . '/isosentinel-config.php',
        dirname(__DIR__) . '/config/config.php',
    ];

    foreach ($candidates as $path) {
        if (is_file($path) && is_readable($path)) {
            $loaded = require $path;
            if (is_array($loaded)) {
                $cached = $loaded;
                return $cached;
            }
        }
    }

    throw new RuntimeException(
        'Database configuration missing. Copy config/config.example.php to config/config.php and enter your MySQL credentials.'
    );
}

function iso_config(string $key, mixed $default = null): mixed
{
    $cfg = iso_load_config();
    return $cfg[$key] ?? $default;
}

function iso_is_production(): bool
{
    return strtolower((string)iso_config('APP_ENV', 'production')) === 'production';
}
