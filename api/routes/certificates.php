<?php
declare(strict_types=1);

function iso_handle_certificates_list(): never
{
    iso_require_admin();
    $rows = iso_db()->query('SELECT * FROM certificates ORDER BY issueDate DESC')->fetchAll();
    foreach ($rows as &$r) {
        $r['score'] = (int)($r['score'] ?? 0);
    }
    iso_json($rows);
}

function iso_handle_certificates_update(string $id): never
{
    $user = iso_require_admin();
    if (!iso_is_valid_id($id)) {
        iso_error('Invalid certificate ID.', 400);
    }

    $body = iso_read_json_body();
    $verificationStatus = ($body['verificationStatus'] ?? '') === 'revoked' ? 'revoked' : 'verified';

    $pdo = iso_db();
    $upd = $pdo->prepare('UPDATE certificates SET verificationStatus = ? WHERE certificateId = ? OR id = ?');
    $upd->execute([$verificationStatus, $id, $id]);

    $sel = $pdo->prepare('SELECT * FROM certificates WHERE certificateId = ? OR id = ? LIMIT 1');
    $sel->execute([$id, $id]);
    $row = $sel->fetch();
    if (!$row) {
        iso_error('Certificate not found.', 404);
    }

    iso_audit_log($user['uid'], $user['email'], 'CERTIFICATE_STATUS_CHANGED', 'certificate', $id, "Status set to {$verificationStatus}");
    $row['score'] = (int)($row['score'] ?? 0);
    iso_json($row);
}

function iso_handle_certificates_verify(string $certificateId): never
{
    if (!iso_is_valid_id($certificateId)) {
        iso_error('Invalid certificate identifier.', 400);
    }

    $stmt = iso_db()->prepare(
        'SELECT certificateId, studentName, courseTitle, score, issueDate, verificationStatus
         FROM certificates WHERE certificateId = ? LIMIT 1'
    );
    $stmt->execute([$certificateId]);
    $row = $stmt->fetch();

    if (!$row) {
        iso_json([
            'valid' => false,
            'error' => 'Certificate not found in ISOSENTINEL registry.',
        ], 404);
    }

    iso_json([
        'valid' => ($row['verificationStatus'] ?? '') === 'verified',
        'certificateId' => (string)$row['certificateId'],
        'studentName' => (string)$row['studentName'],
        'courseTitle' => (string)$row['courseTitle'],
        'score' => (int)($row['score'] ?? 0),
        'issueDate' => (string)$row['issueDate'],
        'verificationStatus' => (string)$row['verificationStatus'],
    ]);
}
