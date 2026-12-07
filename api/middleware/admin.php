<?php
declare(strict_types=1);

function iso_require_admin(): array
{
    $uid = $_SESSION['admin_uid'] ?? null;
    if (!is_string($uid) || $uid === '') {
        iso_error('Administrator authentication required.', 401);
    }

    iso_require_csrf_protection();

    $adminUser = iso_resolve_admin_by_uid($uid);
    if ($adminUser === null) {
        iso_error('Active administrator privileges required.', 403);
    }

    return $adminUser;
}
