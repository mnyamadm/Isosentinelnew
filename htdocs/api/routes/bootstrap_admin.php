<?php
declare(strict_types=1);

function iso_handle_bootstrap_status(): never
{
    $pdo = iso_db();
    $stmt = $pdo->prepare('SELECT initialized, lockedAt FROM bootstrap_config WHERE id = ? LIMIT 1');
    $stmt->execute(['adminSetup']);
    $setup = $stmt->fetch();

    $secret = trim((string)iso_config('ADMIN_BOOTSTRAP_SECRET', ''));

    iso_json([
        'initialized' => (bool)($setup['initialized'] ?? false),
        'lockedAt' => $setup['lockedAt'] ?? null,
        'bootstrapSecretConfigured' => $secret !== '',
    ]);
}

function iso_handle_bootstrap_admin(): never
{
    iso_require_csrf_protection();
    iso_rate_limit('bootstrap', 5, 60);

    $pdo = iso_db();
    $pre = $pdo->prepare('SELECT initialized FROM bootstrap_config WHERE id = ? LIMIT 1');
    $pre->execute(['adminSetup']);
    $preRow = $pre->fetch();
    if ($preRow && (int)$preRow['initialized'] === 1) {
        iso_error('First administrator setup is already permanently locked.', 409);
    }

    $expectedSecret = trim((string)iso_config('ADMIN_BOOTSTRAP_SECRET', ''));
    if ($expectedSecret === '') {
        iso_error(
            'Web bootstrap is disabled because ADMIN_BOOTSTRAP_SECRET is not set in config/config.php.',
            403
        );
    }

    $body = iso_read_json_body();
    $providedSecret = is_string($body['bootstrapSecret'] ?? null) ? trim($body['bootstrapSecret']) : '';
    if ($providedSecret === '' || !hash_equals($expectedSecret, $providedSecret)) {
        iso_error('Invalid one-time administrator bootstrap secret.', 403);
    }

    $fullName = iso_clean_string($body['fullName'] ?? '', 120) ?: 'ISOSENTINEL Administrator';
    $email = strtolower(iso_clean_string($body['email'] ?? '', 254));
    $password = is_string($body['password'] ?? null) ? $body['password'] : '';

    if (!iso_is_valid_email($email)) {
        iso_error('A valid administrator email address is required.', 400);
    }
    if (strlen($password) < 8) {
        iso_error('Administrator password must be at least 8 characters long.', 400);
    }

    $pdo->beginTransaction();
    try {
        $lockStmt = $pdo->prepare('SELECT initialized FROM bootstrap_config WHERE id = ? FOR UPDATE');
        $lockStmt->execute(['adminSetup']);
        $lockRow = $lockStmt->fetch();
        if ($lockRow && (int)$lockRow['initialized'] === 1) {
            $pdo->rollBack();
            iso_error('First administrator setup is already permanently locked.', 409);
        }

        $ts = iso_now_iso();
        $uStmt = $pdo->prepare('SELECT * FROM users WHERE LOWER(email) = ? LIMIT 1');
        $uStmt->execute([$email]);
        $existingUser = $uStmt->fetch();

        if ($existingUser) {
            if (!password_verify($password, (string)($existingUser['passwordHash'] ?? ''))) {
                $pdo->rollBack();
                iso_error('Email already exists with a different password.', 401);
            }
            $uid = (string)$existingUser['uid'];
            $updUser = $pdo->prepare(
                "UPDATE users SET fullName = ?, role = 'admin', accountStatus = 'active', updatedAt = ?, lastLoginAt = ? WHERE uid = ?"
            );
            $updUser->execute([$fullName, $ts, $ts, $uid]);
        } else {
            $uid = iso_gen_id('adm');
            $insUser = $pdo->prepare(
                "INSERT INTO users (uid, fullName, email, passwordHash, photoURL, role, accountStatus, bio, adminNotes, enrolledCourseIds, createdAt, updatedAt, lastLoginAt)
                 VALUES (?, ?, ?, ?, '', 'admin', 'active', '', '', '[]', ?, ?, ?)"
            );
            $insUser->execute([$uid, $fullName, $email, password_hash($password, PASSWORD_DEFAULT), $ts, $ts, $ts]);
        }

        $insAdm = $pdo->prepare(
            "INSERT INTO admins (uid, email, fullName, role, status, createdBy, createdAt, updatedAt)
             VALUES (?, ?, ?, 'admin', 'active', ?, ?, ?)
             ON DUPLICATE KEY UPDATE email = VALUES(email), fullName = VALUES(fullName), role = 'admin', status = 'active', updatedAt = VALUES(updatedAt)"
        );
        $insAdm->execute([$uid, $email, $fullName, $uid, $ts, $ts]);

        $insBoot = $pdo->prepare(
            "INSERT INTO bootstrap_config (id, initialized, firstAdminUid, firstAdminEmail, lockedAt)
             VALUES ('adminSetup', 1, ?, ?, ?)
             ON DUPLICATE KEY UPDATE initialized = 1, firstAdminUid = VALUES(firstAdminUid), firstAdminEmail = VALUES(firstAdminEmail), lockedAt = VALUES(lockedAt)"
        );
        $insBoot->execute([$uid, $email, $ts]);

        $pStmt = $pdo->prepare('SELECT * FROM users WHERE uid = ? LIMIT 1');
        $pStmt->execute([$uid]);
        $profileRow = $pStmt->fetch();

        $pdo->commit();

        iso_audit_log(
            $uid,
            $email,
            'ADMIN_BOOTSTRAP_COMPLETED',
            'admin',
            $uid,
            'First administrator provisioned in MySQL and setup permanently locked.'
        );

        session_regenerate_id(true);
        $_SESSION['admin_uid'] = $uid;
        $_SESSION['admin_email'] = $email;
        $csrfToken = iso_rotate_csrf_token();

        iso_json([
            'initialized' => true,
            'uid' => $uid,
            'email' => $email,
            'name' => $fullName,
            'role' => 'admin',
            'isAdmin' => true,
            'csrfToken' => $csrfToken,
            'profile' => iso_map_user_profile($profileRow ?: []),
        ], 201);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}
