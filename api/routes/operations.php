<?php
declare(strict_types=1);

// ======================== CONTACT MESSAGES ========================

function iso_handle_contact_list(): never
{
    iso_require_admin();
    $rows = iso_db()->query('SELECT * FROM contact_messages ORDER BY createdAt DESC')->fetchAll();
    iso_json($rows);
}

function iso_handle_contact_create(): never
{
    iso_require_csrf_protection();
    iso_rate_limit('contact', 5, 60);

    $body = iso_read_json_body();
    $name = iso_clean_string($body['name'] ?? '', 120);
    $email = iso_clean_string($body['email'] ?? '', 254);
    $subject = iso_clean_string($body['subject'] ?? '', 160) ?: 'General Inquiry';
    $message = iso_clean_string($body['message'] ?? '', 2000);

    if ($name === '' || !iso_is_valid_email($email) || strlen($message) < 5) {
        iso_error('Please provide a valid name, email address, and message (at least 5 characters).', 400);
    }

    $id = iso_gen_id('msg');
    $stmt = iso_db()->prepare(
        "INSERT INTO contact_messages (id, name, email, subject, message, status, createdAt)
         VALUES (?, ?, ?, ?, ?, 'unread', ?)"
    );
    $stmt->execute([$id, $name, $email, $subject, $message, iso_now_iso()]);

    iso_json([
        'saved' => true,
        'id' => $id,
        'message' => 'Your inquiry has been stored securely in the ISOSENTINEL command queue.',
    ], 201);
}

function iso_handle_contact_update(string $id): never
{
    iso_require_admin();
    if (!iso_is_valid_id($id)) {
        iso_error('Invalid message ID.', 400);
    }
    $body = iso_read_json_body();
    $status = in_array($body['status'] ?? '', ['unread', 'read', 'resolved'], true) ? (string)$body['status'] : '';
    if ($status === '') {
        iso_error('Invalid status.', 400);
    }

    $upd = iso_db()->prepare('UPDATE contact_messages SET status = ? WHERE id = ?');
    $upd->execute([$status, $id]);
    iso_json(['updated' => true, 'id' => $id, 'status' => $status]);
}

function iso_handle_contact_delete(string $id): never
{
    iso_require_admin();
    if (!iso_is_valid_id($id)) {
        iso_error('Invalid message ID.', 400);
    }
    $del = iso_db()->prepare('DELETE FROM contact_messages WHERE id = ?');
    $del->execute([$id]);
    iso_json(['deleted' => true, 'id' => $id]);
}

// ======================== NOTIFICATIONS & AUDIT LOGS ========================

function iso_handle_notifications_list(): never
{
    iso_require_admin();
    $rows = iso_db()->query('SELECT * FROM notifications ORDER BY createdAt DESC')->fetchAll();
    foreach ($rows as &$r) {
        $r['read'] = (bool)($r['read'] ?? false);
    }
    iso_json($rows);
}

function iso_handle_notifications_create(): never
{
    $user = iso_require_admin();
    $body = iso_read_json_body();
    $recipientId = iso_clean_string($body['recipientId'] ?? '', 128) ?: 'all';
    $title = iso_clean_string($body['title'] ?? '', 160);
    $message = iso_clean_string($body['message'] ?? '', 2000);
    $type = in_array($body['type'] ?? '', ['info', 'success', 'warning', 'security'], true) ? (string)$body['type'] : 'info';

    if ($title === '' || $message === '') {
        iso_error('Title and message are required.', 400);
    }

    $id = iso_gen_id('ntf');
    $pdo = iso_db();
    $ins = $pdo->prepare(
        'INSERT INTO notifications (id, recipientId, title, message, type, `read`, createdAt)
         VALUES (?, ?, ?, ?, ?, 0, ?)'
    );
    $ins->execute([$id, $recipientId, $title, $message, $type, iso_now_iso()]);

    iso_audit_log($user['uid'], $user['email'], 'NOTIFICATION_SENT', 'notification', $id, "Sent \"{$title}\" to {$recipientId}");
    $sel = $pdo->prepare('SELECT * FROM notifications WHERE id = ? LIMIT 1');
    $sel->execute([$id]);
    $created = $sel->fetch() ?: [];
    if ($created) {
        $created['read'] = (bool)($created['read'] ?? false);
    }
    iso_json($created, 201);
}

function iso_handle_notifications_mark_read(string $id): never
{
    iso_require_admin();
    if (!iso_is_valid_id($id)) {
        iso_error('Invalid notification ID.', 400);
    }

    $pdo = iso_db();
    $sel = $pdo->prepare('SELECT id FROM notifications WHERE id = ? LIMIT 1');
    $sel->execute([$id]);
    if (!$sel->fetch()) {
        iso_error('Notification not found.', 404);
    }

    $upd = $pdo->prepare('UPDATE notifications SET `read` = 1 WHERE id = ?');
    $upd->execute([$id]);
    iso_json(['read' => true, 'id' => $id]);
}

function iso_handle_logs_list(): never
{
    iso_require_admin();
    $rows = iso_db()->query('SELECT * FROM activity_logs ORDER BY createdAt DESC LIMIT 500')->fetchAll();
    iso_json($rows);
}

// ======================== SITE SETTINGS ========================

function iso_handle_settings_public_get(): never
{
    iso_json(iso_get_site_settings_obj());
}

function iso_handle_settings_public_put(): never
{
    $user = iso_require_admin();
    $body = iso_read_json_body();
    $current = iso_get_site_settings_obj();

    $next = [
        'platformName' => iso_clean_string($body['platformName'] ?? '', 120) ?: (string)$current['platformName'],
        'tagline' => iso_clean_string($body['tagline'] ?? '', 200) ?: (string)$current['tagline'],
        'heroHeading' => iso_clean_string($body['heroHeading'] ?? '', 240) ?: (string)$current['heroHeading'],
        'heroSubheading' => iso_clean_string($body['heroSubheading'] ?? '', 1000) ?: (string)$current['heroSubheading'],
        'contactEmail' => iso_clean_string($body['contactEmail'] ?? '', 254) ?: (string)$current['contactEmail'],
        'contactWhatsApp' => iso_clean_string($body['contactWhatsApp'] ?? '', 60) ?: (string)$current['contactWhatsApp'],
        'headquarters' => iso_clean_string($body['headquarters'] ?? '', 160) ?: (string)$current['headquarters'],
        'marqueeText' => iso_clean_string($body['marqueeText'] ?? '', 300) ?: (string)$current['marqueeText'],
        'maintenanceMode' => (bool)($body['maintenanceMode'] ?? false),
        'allowStudentRegistration' => ($body['allowStudentRegistration'] ?? true) !== false,
        'defaultPassingScore' => min(100, max(1, (int)($body['defaultPassingScore'] ?? $current['defaultPassingScore'] ?? 70))),
        'certificateIssuerTitle' => iso_clean_string($body['certificateIssuerTitle'] ?? '', 160) ?: (string)$current['certificateIssuerTitle'],
    ];
    $ts = iso_now_iso();

    $pdo = iso_db();
    $stmt = $pdo->prepare(
        'INSERT INTO site_settings (id, data, updatedAt) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE data = VALUES(data), updatedAt = VALUES(updatedAt)'
    );
    $stmt->execute(['public', json_encode($next, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), $ts]);

    iso_audit_log($user['uid'], $user['email'], 'SETTINGS_UPDATED', 'settings', 'public', 'Updated academy platform settings.');
    iso_json(array_merge($next, ['updatedAt' => $ts]));
}

// ======================== ADMIN TEAM MANAGEMENT ========================

function iso_handle_admins_list(): never
{
    iso_require_admin();
    $rows = iso_db()->query('SELECT * FROM admins ORDER BY createdAt DESC')->fetchAll();
    iso_json($rows);
}

function iso_handle_admins_save(): never
{
    $actor = iso_require_admin();
    $body = iso_read_json_body();

    $email = strtolower(iso_clean_string($body['email'] ?? '', 254));
    $fullName = iso_clean_string($body['fullName'] ?? '', 120);
    $role = in_array($body['role'] ?? '', ['admin', 'instructor', 'content_editor'], true) ? (string)$body['role'] : 'instructor';
    $status = ($body['status'] ?? '') === 'revoked' ? 'revoked' : 'active';
    $rawUid = iso_clean_string($body['uid'] ?? '', 128);
    $initialPassword = is_string($body['password'] ?? null) ? $body['password'] : '';

    if (!iso_is_valid_email($email) || $fullName === '') {
        iso_error('Valid email and full name are required.', 400);
    }

    $pdo = iso_db();
    if ($rawUid !== '') {
        $uStmt = $pdo->prepare('SELECT * FROM users WHERE uid = ? LIMIT 1');
        $uStmt->execute([$rawUid]);
    } else {
        $uStmt = $pdo->prepare('SELECT * FROM users WHERE LOWER(email) = ? LIMIT 1');
        $uStmt->execute([$email]);
    }
    $targetUser = $uStmt->fetch();
    $ts = iso_now_iso();

    $pdo->beginTransaction();
    try {
        if (!$targetUser) {
            if (strlen($initialPassword) < 8) {
                $pdo->rollBack();
                iso_error(
                    'No existing account matches that email. Provide an initial password (8+ chars) to create the team account.',
                    400
                );
            }
            $targetUid = ($rawUid !== '' && iso_is_valid_id($rawUid)) ? $rawUid : iso_gen_id('adm');
            $insU = $pdo->prepare(
                "INSERT INTO users (uid, fullName, email, passwordHash, photoURL, role, accountStatus, bio, adminNotes, enrolledCourseIds, createdAt, updatedAt, lastLoginAt)
                 VALUES (?, ?, ?, ?, '', ?, 'active', '', '', '[]', ?, ?, ?)"
            );
            $insU->execute([
                $targetUid,
                $fullName,
                $email,
                password_hash($initialPassword, PASSWORD_DEFAULT),
                $role,
                $ts,
                $ts,
                $ts,
            ]);
        } else {
            $targetUid = (string)$targetUser['uid'];
            $updU = $pdo->prepare('UPDATE users SET role = ?, updatedAt = ? WHERE uid = ?');
            $updU->execute([$role, $ts, $targetUid]);
        }

        $exAdmStmt = $pdo->prepare('SELECT createdAt FROM admins WHERE uid = ? LIMIT 1');
        $exAdmStmt->execute([$targetUid]);
        $exAdm = $exAdmStmt->fetch();
        $createdAt = $exAdm ? (string)$exAdm['createdAt'] : $ts;

        $insA = $pdo->prepare(
            'INSERT INTO admins (uid, email, fullName, role, status, createdBy, createdAt, updatedAt)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                email = VALUES(email), fullName = VALUES(fullName), role = VALUES(role),
                status = VALUES(status), updatedAt = VALUES(updatedAt)'
        );
        $insA->execute([$targetUid, $email, $fullName, $role, $status, $actor['uid'], $createdAt, $ts]);

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }

    iso_audit_log($actor['uid'], $actor['email'], 'ADMIN_MEMBER_SAVED', 'admin', $targetUid, "Updated admin role ({$role}) for {$email}");
    $selA = $pdo->prepare('SELECT * FROM admins WHERE uid = ? LIMIT 1');
    $selA->execute([$targetUid]);
    iso_json($selA->fetch() ?: [], 201);
}

function iso_handle_admins_delete(string $uid): never
{
    $actor = iso_require_admin();
    if (!iso_is_valid_id($uid)) {
        iso_error('Invalid admin UID.', 400);
    }
    if ($uid === $actor['uid']) {
        iso_error('You cannot revoke your own active administrator session.', 400);
    }

    $pdo = iso_db();
    $cnt = (int)$pdo->query("SELECT COUNT(*) FROM admins WHERE status = 'active'")->fetchColumn();
    if ($cnt <= 1) {
        iso_error('Cannot revoke the last remaining active administrator.', 409);
    }

    $pdo->beginTransaction();
    try {
        $del = $pdo->prepare('DELETE FROM admins WHERE uid = ?');
        $del->execute([$uid]);
        $upd = $pdo->prepare("UPDATE users SET role = 'revoked', accountStatus = 'suspended', updatedAt = ? WHERE uid = ?");
        $upd->execute([iso_now_iso(), $uid]);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }

    iso_audit_log($actor['uid'], $actor['email'], 'ADMIN_MEMBER_REMOVED', 'admin', $uid, 'Revoked admin access');
    iso_json(['deleted' => true, 'uid' => $uid]);
}

// ======================== MYSQL BACKUP EXPORT (NO DISK ARCHIVES ON INFINITYFREE) ========================

function iso_handle_backups_list(): never
{
    iso_require_admin();
    $rows = iso_db()->query(
        "SELECT id, details, createdAt FROM activity_logs WHERE action = 'MYSQL_BACKUP_EXPORTED' ORDER BY createdAt DESC LIMIT 20"
    )->fetchAll();
    $out = array_map(static fn(array $r): array => [
        'fileName' => (string)($r['details'] ?: ($r['id'] . '.sql')),
        'size' => 0,
        'createdAt' => (string)$r['createdAt'],
    ], $rows);
    iso_json($out);
}

function iso_handle_backups_export(): never
{
    $actor = iso_require_admin();
    $pdo = iso_db();

    $fileName = 'isosentinel-mysql-backup-' . gmdate('Ymd-His') . '.sql';
    iso_audit_log($actor['uid'], $actor['email'], 'MYSQL_BACKUP_EXPORTED', 'database', $fileName, $fileName);

    header('Content-Type: application/sql; charset=utf-8');
    header('Content-Disposition: attachment; filename="' . $fileName . '"');
    header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');

    echo "-- ============================================================================\n";
    echo "-- ISOSENTINEL MySQL Backup Export\n";
    echo "-- Exported: " . iso_now_iso() . "\n";
    echo "-- By: " . $actor['email'] . "\n";
    echo "-- ============================================================================\n\n";
    echo "SET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS = 0;\n\n";

    $tables = $pdo->query('SHOW TABLES')->fetchAll(PDO::FETCH_NUM);
    foreach ($tables as $tRow) {
        $table = (string)$tRow[0];
        if ($table === 'rate_limits') {
            continue;
        }
        $safeTable = '`' . str_replace('`', '``', $table) . '`';
        $createRow = $pdo->query("SHOW CREATE TABLE {$safeTable}")->fetch(PDO::FETCH_NUM);
        if ($createRow && isset($createRow[1])) {
            echo "-- Structure for {$safeTable}\n";
            echo "DROP TABLE IF EXISTS {$safeTable};\n";
            echo $createRow[1] . ";\n\n";
        }

        $stmt = $pdo->query("SELECT * FROM {$safeTable}");
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        if (!empty($rows)) {
            $cols = array_keys($rows[0]);
            $colSql = implode(', ', array_map(static fn(string $c): string => '`' . str_replace('`', '``', $c) . '`', $cols));
            echo "-- Data for {$safeTable}\n";
            foreach ($rows as $row) {
                $vals = [];
                foreach ($cols as $col) {
                    $v = $row[$col];
                    if ($v === null) {
                        $vals[] = 'NULL';
                    } elseif (is_int($v) || is_float($v)) {
                        $vals[] = (string)$v;
                    } else {
                        $vals[] = $pdo->quote((string)$v);
                    }
                }
                echo "INSERT INTO {$safeTable} ({$colSql}) VALUES (" . implode(', ', $vals) . ");\n";
            }
            echo "\n";
        }
    }

    echo "SET FOREIGN_KEY_CHECKS = 1;\n";
    exit;
}

function iso_handle_backups_create_metadata(): never
{
    $actor = iso_require_admin();
    $fileName = 'isosentinel-mysql-backup-' . gmdate('Ymd-His') . '.sql';
    $ts = iso_now_iso();
    iso_audit_log($actor['uid'], $actor['email'], 'MYSQL_BACKUP_EXPORTED', 'database', $fileName, $fileName);
    iso_json([
        'fileName' => $fileName,
        'size' => 0,
        'createdAt' => $ts,
        'downloadUrl' => '/api/admin/backups/export',
    ], 201);
}
