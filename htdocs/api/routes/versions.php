<?php
declare(strict_types=1);

function iso_handle_versions_list(string $entityType, string $entityId): never
{
    iso_require_admin();
    if (!in_array($entityType, ['lesson', 'subtopic'], true) || !iso_is_valid_id($entityId)) {
        iso_error('Invalid version entity parameters.', 400);
    }

    $stmt = iso_db()->prepare(
        'SELECT * FROM content_versions WHERE entityType = ? AND entityId = ? ORDER BY versionNumber DESC LIMIT 50'
    );
    $stmt->execute([$entityType, $entityId]);
    $rows = $stmt->fetchAll();

    $mapped = array_map(static function (array $r): array {
        $cj = iso_json_decode_array($r['contentJSON'] ?? '{}', []);
        $meta = iso_json_decode_array($r['metadataSnapshot'] ?? '{}', []);
        return [
            'id' => (string)$r['id'],
            'entityType' => (string)$r['entityType'],
            'entityId' => (string)$r['entityId'],
            'versionNumber' => (int)$r['versionNumber'],
            'title' => (string)$r['title'],
            'subtitle' => (string)($r['subtitle'] ?? ''),
            'description' => (string)($r['description'] ?? ''),
            'introHTML' => (string)($r['introHTML'] ?? ''),
            'sanitizedContentHTML' => (string)($r['sanitizedContentHTML'] ?? ''),
            'contentJSON' => $cj === [] ? new stdClass() : $cj,
            'attachments' => iso_json_decode_array($r['attachments'] ?? '[]', []),
            'metadataSnapshot' => $meta === [] ? new stdClass() : $meta,
            'status' => (string)($r['status'] ?? 'draft'),
            'changeSummary' => (string)($r['changeSummary'] ?? ''),
            'createdBy' => (string)($r['createdBy'] ?? ''),
            'createdByEmail' => (string)($r['createdByEmail'] ?? ''),
            'createdAt' => (string)($r['createdAt'] ?? ''),
        ];
    }, $rows);

    iso_json($mapped);
}

function iso_handle_versions_restore(string $versionId): never
{
    $user = iso_require_admin();
    if (!iso_is_valid_id($versionId)) {
        iso_error('Invalid version ID.', 400);
    }

    $pdo = iso_db();
    $vStmt = $pdo->prepare('SELECT * FROM content_versions WHERE id = ? LIMIT 1');
    $vStmt->execute([$versionId]);
    $ver = $vStmt->fetch();
    if (!$ver) {
        iso_error('Version snapshot not found.', 404);
    }

    $entityType = (string)$ver['entityType'];
    $entityId = (string)$ver['entityId'];
    $ts = iso_now_iso();

    if ($entityType === 'lesson') {
        $lStmt = $pdo->prepare('SELECT * FROM lessons WHERE id = ? LIMIT 1');
        $lStmt->execute([$entityId]);
        $existing = $lStmt->fetch();
        if (!$existing) {
            iso_error('Target topic no longer exists.', 404);
        }

        $snap = iso_json_decode_array($ver['metadataSnapshot'] ?? '{}', []);
        $pdo->beginTransaction();
        try {
            $upd = $pdo->prepare(
                'UPDATE lessons SET
                    title = ?, subtitle = ?, description = ?, introHTML = ?, sanitizedContentHTML = ?, contentJSON = ?, attachments = ?,
                    icon = COALESCE(?, icon), coverImage = COALESCE(?, coverImage), difficulty = COALESCE(?, difficulty),
                    estimatedDuration = COALESCE(?, estimatedDuration), seoDescription = COALESCE(?, seoDescription),
                    updatedAt = ?
                 WHERE id = ?'
            );
            $upd->execute([
                (string)$ver['title'],
                (string)($ver['subtitle'] ?? ''),
                (string)($ver['description'] ?? ''),
                (string)($ver['introHTML'] ?? ''),
                (string)($ver['sanitizedContentHTML'] ?? ''),
                (string)($ver['contentJSON'] ?? '{}'),
                (string)($ver['attachments'] ?? '[]'),
                is_string($snap['icon'] ?? null) ? $snap['icon'] : null,
                is_string($snap['coverImage'] ?? null) ? $snap['coverImage'] : null,
                is_string($snap['difficulty'] ?? null) ? $snap['difficulty'] : null,
                is_string($snap['estimatedDuration'] ?? null) ? $snap['estimatedDuration'] : null,
                is_string($snap['seoDescription'] ?? null) ? $snap['seoDescription'] : null,
                $ts,
                $entityId,
            ]);

            iso_record_content_version([
                'entityType' => 'lesson',
                'entityId' => $entityId,
                'title' => (string)$ver['title'],
                'subtitle' => (string)($ver['subtitle'] ?? ''),
                'description' => (string)($ver['description'] ?? ''),
                'introHTML' => (string)($ver['introHTML'] ?? ''),
                'sanitizedContentHTML' => (string)($ver['sanitizedContentHTML'] ?? ''),
                'contentJSON' => (string)($ver['contentJSON'] ?? '{}'),
                'attachments' => (string)($ver['attachments'] ?? '[]'),
                'metadataSnapshot' => $snap,
                'status' => (string)$existing['status'],
                'changeSummary' => 'Restored from version #' . $ver['versionNumber'],
                'actorId' => $user['uid'],
                'actorEmail' => $user['email'],
            ]);

            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        iso_audit_log($user['uid'], $user['email'], 'LESSON_VERSION_RESTORED', 'lesson', $entityId, "Restored \"{$ver['title']}\" from version #{$ver['versionNumber']}");
        $lStmt->execute([$entityId]);
        iso_json(['restoredType' => 'lesson', 'entity' => iso_map_lesson($lStmt->fetch() ?: [], true, true)]);
    }

    $sStmt = $pdo->prepare('SELECT * FROM subtopics WHERE id = ? LIMIT 1');
    $sStmt->execute([$entityId]);
    $existingSub = $sStmt->fetch();
    if (!$existingSub) {
        iso_error('Target subtopic no longer exists.', 404);
    }

    $subSnap = iso_json_decode_array($ver['metadataSnapshot'] ?? '{}', []);
    $pdo->beginTransaction();
    try {
        $updS = $pdo->prepare(
            'UPDATE subtopics SET
                title = ?, description = ?, sanitizedContentHTML = ?, contentJSON = ?, attachments = ?,
                icon = COALESCE(?, icon), updatedAt = ?
             WHERE id = ?'
        );
        $updS->execute([
            (string)$ver['title'],
            (string)($ver['description'] ?? ''),
            (string)($ver['sanitizedContentHTML'] ?? ''),
            (string)($ver['contentJSON'] ?? '{}'),
            (string)($ver['attachments'] ?? '[]'),
            is_string($subSnap['icon'] ?? null) ? $subSnap['icon'] : null,
            $ts,
            $entityId,
        ]);

        $updL = $pdo->prepare('UPDATE lessons SET updatedAt = ? WHERE id = ?');
        $updL->execute([$ts, $existingSub['lessonId']]);

        iso_record_content_version([
            'entityType' => 'subtopic',
            'entityId' => $entityId,
            'title' => (string)$ver['title'],
            'description' => (string)($ver['description'] ?? ''),
            'sanitizedContentHTML' => (string)($ver['sanitizedContentHTML'] ?? ''),
            'contentJSON' => (string)($ver['contentJSON'] ?? '{}'),
            'attachments' => (string)($ver['attachments'] ?? '[]'),
            'metadataSnapshot' => $subSnap,
            'status' => (string)$existingSub['status'],
            'changeSummary' => 'Restored from version #' . $ver['versionNumber'],
            'actorId' => $user['uid'],
            'actorEmail' => $user['email'],
        ]);

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }

    iso_audit_log($user['uid'], $user['email'], 'SUBTOPIC_VERSION_RESTORED', 'subtopic', $entityId, "Restored subtopic \"{$ver['title']}\" from version #{$ver['versionNumber']}");
    $sStmt->execute([$entityId]);
    iso_json(['restoredType' => 'subtopic', 'entity' => iso_map_subtopic($sStmt->fetch() ?: [])]);
}
