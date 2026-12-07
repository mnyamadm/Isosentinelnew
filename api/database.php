<?php
declare(strict_types=1);

function iso_db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $host = (string)iso_config('DB_HOST', 'localhost');
    $port = (int)iso_config('DB_PORT', 3306);
    $name = (string)iso_config('DB_NAME', '');
    $user = (string)iso_config('DB_USER', '');
    $pass = (string)iso_config('DB_PASS', '');
    $charset = (string)iso_config('DB_CHARSET', 'utf8mb4');

    if ($name === '' || $user === '') {
        throw new RuntimeException('MySQL database name or username is not configured.');
    }

    $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=%s', $host, $port, $name, $charset);
    $options = [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ];

    $pdo = new PDO($dsn, $user, $pass, $options);
    $pdo->exec("SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci");
    return $pdo;
}
