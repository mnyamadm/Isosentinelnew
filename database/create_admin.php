<?php
declare(strict_types=1);

/**
 * ISOSENTINEL CLI Helper: Create or Reset an Administrator in MySQL
 *
 * Uses PHP password_hash(..., PASSWORD_DEFAULT) and locks bootstrap_config.
 * Intended for local CLI administration or SSH-enabled servers.
 * On InfinityFree shared hosting (without SSH), use /admin/setup instead.
 *
 * Usage:
 *   php database/create_admin.php admin@example.com "Full Name" "StrongPassword123!"
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit("CLI only.\n");
}

if ($argc < 4) {
    fwrite(STDERR, "Usage: php database/create_admin.php <email> <fullName> <password>\n");
    exit(1);
}

$email = strtolower(trim($argv[1]));
$fullName = trim($argv[2]) ?: 'ISOSENTINEL Administrator';
$password = $argv[3];

if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    fwrite(STDERR, "Invalid email address.\n");
    exit(1);
}
if (strlen($password) < 8) {
    fwrite(STDERR, "Password must be at least 8 characters long.\n");
    exit(1);
}

require_once __DIR__ . '/../api/config.php';
require_once __DIR__ . '/../api/database.php';

$pdo = iso_db();
$ts = gmdate('Y-m-d\TH:i:s.000\Z');
$hash = password_hash($password, PASSWORD_DEFAULT);

$pdo->beginTransaction();
try {
    $stmt = $pdo->prepare('SELECT uid FROM users WHERE LOWER(email) = ? LIMIT 1');
    $stmt->execute([$email]);
    $existingUid = $stmt->fetchColumn();

    if ($existingUid) {
        $uid = (string)$existingUid;
        $upd = $pdo->prepare(
            "UPDATE users SET fullName = ?, passwordHash = ?, role = 'admin', accountStatus = 'active', updatedAt = ? WHERE uid = ?"
        );
        $upd->execute([$fullName, $hash, $ts, $uid]);
    } else {
        $uid = 'adm_' . bin2hex(random_bytes(8));
        $ins = $pdo->prepare(
            "INSERT INTO users (uid, fullName, email, passwordHash, photoURL, role, accountStatus, bio, adminNotes, enrolledCourseIds, createdAt, updatedAt, lastLoginAt)
             VALUES (?, ?, ?, ?, '', 'admin', 'active', '', '', '[]', ?, ?, ?)"
        );
        $ins->execute([$uid, $fullName, $email, $hash, $ts, $ts, $ts]);
    }

    $admStmt = $pdo->prepare(
        "INSERT INTO admins (uid, email, fullName, role, status, createdBy, createdAt, updatedAt)
         VALUES (?, ?, ?, 'admin', 'active', ?, ?, ?)
         ON DUPLICATE KEY UPDATE email = VALUES(email), fullName = VALUES(fullName), role = 'admin', status = 'active', updatedAt = VALUES(updatedAt)"
    );
    $admStmt->execute([$uid, $email, $fullName, $uid, $ts, $ts]);

    $boot = $pdo->prepare(
        "INSERT INTO bootstrap_config (id, initialized, firstAdminUid, firstAdminEmail, lockedAt)
         VALUES ('adminSetup', 1, ?, ?, ?)
         ON DUPLICATE KEY UPDATE initialized = 1, firstAdminUid = COALESCE(firstAdminUid, VALUES(firstAdminUid)), firstAdminEmail = COALESCE(firstAdminEmail, VALUES(firstAdminEmail)), lockedAt = COALESCE(lockedAt, VALUES(lockedAt))"
    );
    $boot->execute([$uid, $email, $ts]);

    $pdo->commit();
    echo "Administrator {$email} ({$uid}) saved cleanly in MySQL.\n";
} catch (Throwable $e) {
    $pdo->rollBack();
    fwrite(STDERR, "Error: " . $e->getMessage() . "\n");
    exit(1);
}
