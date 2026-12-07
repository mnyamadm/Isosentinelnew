<?php
declare(strict_types=1);

function iso_resolve_admin_by_uid(string $uid): ?array
{
    if (!iso_is_valid_id($uid)) {
        return null;
    }
    $pdo = iso_db();

    $uStmt = $pdo->prepare('SELECT uid, fullName, email, photoURL, accountStatus, bio FROM users WHERE uid = ? LIMIT 1');
    $uStmt->execute([$uid]);
    $userRow = $uStmt->fetch();
    if (!$userRow || ($userRow['accountStatus'] ?? '') !== 'active') {
        return null;
    }

    $aStmt = $pdo->prepare("SELECT role, status FROM admins WHERE uid = ? AND status = 'active' LIMIT 1");
    $aStmt->execute([$uid]);
    $adminRow = $aStmt->fetch();
    if (!$adminRow) {
        return null;
    }

    $email = (string)$userRow['email'];
    $fullName = (string)$userRow['fullName'];
    return [
        'uid' => (string)$userRow['uid'],
        'email' => $email,
        'name' => $fullName !== '' ? $fullName : explode('@', $email)[0],
        'picture' => (string)($userRow['photoURL'] ?? ''),
        'role' => (string)$adminRow['role'],
        'isAdmin' => true,
        'accountStatus' => 'active',
        'bio' => (string)($userRow['bio'] ?? ''),
    ];
}

function iso_optional_auth(): ?array
{
    $uid = $_SESSION['admin_uid'] ?? null;
    if (!is_string($uid) || $uid === '') {
        return null;
    }
    $method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
    if (in_array($method, ['POST', 'PUT', 'PATCH', 'DELETE'], true)) {
        if (!iso_same_origin_check()) {
            return null;
        }
        $provided = (string)($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '');
        if ($provided === '' || !hash_equals(iso_get_csrf_token(), $provided)) {
            return null;
        }
    }
    return iso_resolve_admin_by_uid($uid);
}
