<?php
declare(strict_types=1);

/**
 * ISOSENTINEL CLI Helper: Generate SQLite -> MySQL Migration Dump
 *
 * Non-destructive by default (uses INSERT IGNORE).
 * Pass --overwrite to emit REPLACE INTO statements instead.
 *
 * Usage:
 *   php database/sqlite_to_mysql_migrator.php path/to/isosentinel.db output.sql [--overwrite]
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit("CLI only.\n");
}

$args = $argv;
array_shift($args);
$overwrite = in_array('--overwrite', $args, true);
$positional = array_values(array_filter($args, static fn(string $a): bool => !str_starts_with($a, '--')));

$sqlitePath = $positional[0] ?? (__DIR__ . '/../data/isosentinel.db');
$outputPath = $positional[1] ?? (__DIR__ . '/migrated_data.sql');

if (!is_file($sqlitePath)) {
    fwrite(STDERR, "SQLite database not found: {$sqlitePath}\n");
    exit(1);
}

$pdo = new PDO('sqlite:' . $sqlitePath);
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);

// Order matters for Foreign Keys
$tables = [
    'schema_migrations',
    'users',
    'admins',
    'bootstrap_config',
    'categories',
    'courses',
    'lessons',
    'subtopics',
    'content_versions',
    'videos',
    'media',
    'assessments',
    'assessment_questions',
    'assessment_attempts',
    'student_progress',
    'certificates',
    'contact_messages',
    'notifications',
    'activity_logs',
    'site_settings',
];

$sqlVerb = $overwrite ? 'REPLACE INTO' : 'INSERT IGNORE INTO';
$fh = fopen($outputPath, 'wb');
if ($fh === false) {
    fwrite(STDERR, "Failed to open output SQL file: {$outputPath}\n");
    exit(1);
}

fwrite($fh, "-- ISOSENTINEL SQLite to MySQL Migration Export\n");
fwrite($fh, "-- Generated: " . gmdate('c') . "\n");
fwrite($fh, "-- Mode: " . ($overwrite ? 'OVERWRITE (REPLACE INTO)' : 'NON-DESTRUCTIVE (INSERT IGNORE)') . "\n\n");
fwrite($fh, "SET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS = 0;\n\n");

function sqlLiteral(mixed $val): string
{
    if ($val === null) {
        return 'NULL';
    }
    if (is_int($val) || is_float($val)) {
        return (string)$val;
    }
    $str = (string)$val;
    $escaped = str_replace(
        ["\\", "\0", "\n", "\r", "'", "\"", "\x1a"],
        ["\\\\", "\\0", "\\n", "\\r", "\\'", "\\\"", "\\Z"],
        $str
    );
    return "'{$escaped}'";
}

$totalRows = 0;
foreach ($tables as $table) {
    $exists = $pdo->query("SELECT name FROM sqlite_master WHERE type='table' AND name=" . $pdo->quote($table))->fetchColumn();
    if (!$exists) {
        continue;
    }

    $rows = $pdo->query("SELECT * FROM \"{$table}\"")->fetchAll();
    if (!$rows) {
        continue;
    }

    fwrite($fh, "-- Table: {$table} (" . count($rows) . " rows)\n");
    foreach ($rows as $row) {
        if ($table === 'media' && !array_key_exists('sourceType', $row)) {
            $url = (string)($row['downloadURL'] ?? '');
            $row['sourceType'] = str_starts_with($url, '/uploads/') ? 'upload' : 'external';
            $row['externalProvider'] = '';
        }
        $cols = array_keys($row);
        $colSql = implode(', ', array_map(static fn(string $c): string => "`{$c}`", $cols));
        $valSql = implode(', ', array_map('sqlLiteral', array_values($row)));
        fwrite($fh, "{$sqlVerb} `{$table}` ({$colSql}) VALUES ({$valSql});\n");
        $totalRows++;
    }
    fwrite($fh, "\n");
}

fwrite($fh, "SET FOREIGN_KEY_CHECKS = 1;\n");
fclose($fh);

echo "Exported {$totalRows} row(s) cleanly to {$outputPath}\n";
if ($totalRows > 0) {
    echo "NOTE: Migrated Node.js scrypt password hashes in `users` must be reset via MySQL or /api/auth/change-password or a PHP password_hash() value before signing into PHP.\n";
}
