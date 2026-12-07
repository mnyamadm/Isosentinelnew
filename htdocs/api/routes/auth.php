<?php
declare(strict_types=1);

function iso_handle_health(): never
{
    $dbStatus = 'mysql';
    try {
        iso_db()->query('SELECT 1');
    } catch (Throwable) {
        $dbStatus = 'mysql-unconfigured';
    }
    iso_json([
        'status' => 'ok',
        'service' => 'isosentinel-api',
        'runtime' => 'php-' . PHP_VERSION,
        'database' => $dbStatus,
        'timestamp' => iso_now_iso(),
    ]);
}

function iso_handle_csrf(): never
{
    iso_json([
        'csrfToken' => iso_get_csrf_token(),
    ]);
}

function iso_handle_admin_login(): never
{
    iso_require_csrf_protection();
    iso_rate_limit('login', 15, 60);

    $body = iso_read_json_body();
    $email = strtolower(iso_clean_string($body['email'] ?? '', 254));
    $password = is_string($body['password'] ?? null) ? $body['password'] : '';

    if (!iso_is_valid_email($email) || $password === '') {
        iso_error('Administrator email address and password are required.', 400);
    }

    $pdo = iso_db();
    $stmt = $pdo->prepare('SELECT * FROM users WHERE LOWER(email) = ? LIMIT 1');
    $stmt->execute([$email]);
    $userRow = $stmt->fetch();

    if (!$userRow || !password_verify($password, (string)($userRow['passwordHash'] ?? ''))) {
        iso_error('Invalid administrator credentials.', 401);
    }

    if (($userRow['accountStatus'] ?? '') !== 'active') {
        iso_error('This administrator account has been suspended.', 403);
    }

    $uid = (string)$userRow['uid'];
    $admStmt = $pdo->prepare("SELECT role FROM admins WHERE uid = ? AND status = 'active' LIMIT 1");
    $admStmt->execute([$uid]);
    $adminRow = $admStmt->fetch();

    if (!$adminRow) {
        iso_error('Administrator privileges are required to sign in.', 403);
    }

    $ts = iso_now_iso();
    $upd = $pdo->prepare('UPDATE users SET lastLoginAt = ?, updatedAt = ? WHERE uid = ?');
    $upd->execute([$ts, $ts, $uid]);

    // Rehash password automatically if PHP upgrades default algorithm
    if (password_needs_rehash((string)$userRow['passwordHash'], PASSWORD_DEFAULT)) {
        $rehash = $pdo->prepare('UPDATE users SET passwordHash = ? WHERE uid = ?');
        $rehash->execute([password_hash($password, PASSWORD_DEFAULT), $uid]);
    }

    session_regenerate_id(true);
    $_SESSION['admin_uid'] = $uid;
    $_SESSION['admin_email'] = (string)$userRow['email'];
    $csrfToken = iso_rotate_csrf_token();

    $u2 = $pdo->prepare('SELECT * FROM users WHERE uid = ? LIMIT 1');
    $u2->execute([$uid]);
    $updatedRow = $u2->fetch() ?: $userRow;

    iso_audit_log($uid, (string)$userRow['email'], 'ADMIN_LOGIN', 'admin', $uid, 'Administrator signed in.');

    iso_json([
        'uid' => $uid,
        'email' => (string)$userRow['email'],
        'name' => (string)$userRow['fullName'],
        'role' => (string)$adminRow['role'],
        'isAdmin' => true,
        'csrfToken' => $csrfToken,
        'profile' => iso_map_user_profile($updatedRow),
    ]);
}

function iso_handle_logout(): never
{
    iso_require_csrf_protection();
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();
        setcookie(
            session_name(),
            '',
            time() - 42000,
            $params['path'],
            $params['domain'],
            (bool)$params['secure'],
            (bool)$params['httponly']
        );
    }
    session_destroy();
    iso_json(['loggedOut' => true]);
}

function iso_handle_session(): never
{
    $uid = $_SESSION['admin_uid'] ?? null;
    if (!is_string($uid) || $uid === '') {
        iso_error('Administrator authentication required.', 401);
    }
    $user = iso_resolve_admin_by_uid($uid);
    if ($user === null) {
        iso_error('Administrator session not found.', 401);
    }

    $stmt = iso_db()->prepare('SELECT * FROM users WHERE uid = ? LIMIT 1');
    $stmt->execute([$user['uid']]);
    $row = $stmt->fetch();
    if (!$row) {
        iso_error('Administrator session not found.', 401);
    }

    iso_json([
        'uid' => $user['uid'],
        'email' => $user['email'],
        'name' => $user['name'],
        'role' => $user['role'],
        'isAdmin' => true,
        'accountStatus' => $user['accountStatus'],
        'csrfToken' => iso_get_csrf_token(),
        'profile' => iso_map_user_profile($row),
    ]);
}

function iso_handle_change_password(): never
{
    $user = iso_require_admin();
    $body = iso_read_json_body();
    $currentPassword = is_string($body['currentPassword'] ?? null) ? $body['currentPassword'] : '';
    $newPassword = is_string($body['newPassword'] ?? null) ? $body['newPassword'] : '';

    if (strlen($newPassword) < 8) {
        iso_error('New password must be at least 8 characters long.', 400);
    }

    $pdo = iso_db();
    $stmt = $pdo->prepare('SELECT passwordHash FROM users WHERE uid = ? LIMIT 1');
    $stmt->execute([$user['uid']]);
    $row = $stmt->fetch();

    if (!$row || !password_verify($currentPassword, (string)$row['passwordHash'])) {
        iso_error('Current password is incorrect.', 401);
    }

    $upd = $pdo->prepare('UPDATE users SET passwordHash = ?, updatedAt = ? WHERE uid = ?');
    $upd->execute([password_hash($newPassword, PASSWORD_DEFAULT), iso_now_iso(), $user['uid']]);
    iso_audit_log($user['uid'], $user['email'], 'ADMIN_PASSWORD_CHANGED', 'admin', $user['uid'], 'Administrator changed password.');

    iso_json(['updated' => true]);
}
