<?php
declare(strict_types=1);

function iso_handle_subtopics_list(string $lessonId): never
{
    if (!iso_is_valid_id($lessonId)) {
        iso_error('Invalid topic ID.', 400);
    }
    $user = iso_optional_auth();
    $isAdmin = $user !== null;

    $stmt = iso_db()->prepare('SELECT id, status FROM lessons WHERE id = ? LIMIT 1');
    $stmt->execute([$lessonId]);
    $lesson = $stmt->fetch();
    if (!$lesson || (($lesson['status'] ?? '') !== 'published' && !$isAdmin)) {
        iso_error('Topic not found.', 404);
    }

    iso_json(iso_get_lesson_subtopics_filtered($lessonId, $isAdmin));
}

function iso_handle_subtopics_create(string $lessonId): never
{
    $user = iso_require_admin();
    if (!iso_is_valid_id($lessonId)) {
        iso_error('Invalid topic ID.', 400);
    }

    $pdo = iso_db();
    $pStmt = $pdo->prepare('SELECT id, title FROM lessons WHERE id = ? LIMIT 1');
    $pStmt->execute([$lessonId]);
    $parentTopic = $pStmt->fetch();
    if (!$parentTopic) {
        iso_error('Parent topic not found.', 404);
    }

    $body = iso_read_json_body();
    $title = iso_clean_string($body['title'] ?? '', 200);
    if ($title === '') {
        iso_error('Subtopic title is required.', 400);
    }

    $parentSubtopicId = null;
    if (!empty($body['parentSubtopicId'])) {
        $candidateParent = iso_clean_string($body['parentSubtopicId'], 128);
        if (!iso_is_valid_id($candidateParent)) {
            iso_error('Invalid parent subtopic ID.', 400);
        }
        $chkParent = $pdo->prepare('SELECT id FROM subtopics WHERE id = ? AND lessonId = ? LIMIT 1');
        $chkParent->execute([$candidateParent, $lessonId]);
        if (!$chkParent->fetch()) {
            iso_error('Parent subtopic does not belong to this topic.', 400);
        }
        $parentSubtopicId = $candidateParent;
    }

    $id = iso_is_valid_id($body['id'] ?? null) ? (string)$body['id'] : iso_gen_id('sub');
    $slug = iso_ensure_unique_subtopic_slug($lessonId, iso_clean_string($body['slug'] ?? '', 220) ?: $title);
    $status = in_array($body['status'] ?? '', ['draft', 'published', 'unpublished'], true) ? (string)$body['status'] : 'draft';
    $description = iso_clean_string($body['description'] ?? '', 1000);
    $icon = iso_clean_string($body['icon'] ?? '', 60) ?: 'FileText';
    $sanitizedHtml = iso_sanitize_html_basic(is_string($body['sanitizedContentHTML'] ?? null) ? $body['sanitizedContentHTML'] : '');
    $contentJsonStr = is_array($body['contentJSON'] ?? null)
        ? json_encode($body['contentJSON'], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)
        : '{}';
    $attachmentsStr = json_encode(iso_sanitize_attachment_list($body['attachments'] ?? []), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);

    $maxStmt = $pdo->prepare('SELECT COALESCE(MAX(sortOrder), -1) AS maxOrder FROM subtopics WHERE lessonId = ?');
    $maxStmt->execute([$lessonId]);
    $maxRow = $maxStmt->fetch();
    $sortOrder = array_key_exists('sortOrder', $body) ? (int)$body['sortOrder'] : ((int)($maxRow['maxOrder'] ?? -1) + 1);
    $ts = iso_now_iso();

    $pdo->beginTransaction();
    try {
        $ins = $pdo->prepare(
            'INSERT INTO subtopics (
                id, lessonId, parentSubtopicId, title, slug, description, contentJSON, sanitizedContentHTML,
                icon, attachments, sortOrder, status, publishedAt, createdAt, updatedAt
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $ins->execute([
            $id,
            $lessonId,
            $parentSubtopicId,
            $title,
            $slug,
            $description,
            $contentJsonStr,
            $sanitizedHtml,
            $icon,
            $attachmentsStr,
            $sortOrder,
            $status,
            $status === 'published' ? $ts : null,
            $ts,
            $ts,
        ]);

        $updL = $pdo->prepare('UPDATE lessons SET updatedAt = ? WHERE id = ?');
        $updL->execute([$ts, $lessonId]);

        iso_record_content_version([
            'entityType' => 'subtopic',
            'entityId' => $id,
            'title' => $title,
            'description' => $description,
            'sanitizedContentHTML' => $sanitizedHtml,
            'contentJSON' => $contentJsonStr,
            'attachments' => $attachmentsStr,
            'metadataSnapshot' => [
                'lessonId' => $lessonId,
                'parentSubtopicId' => $parentSubtopicId,
                'slug' => $slug,
                'icon' => $icon,
                'sortOrder' => $sortOrder,
            ],
            'status' => $status,
            'changeSummary' => 'Created subtopic',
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

    iso_audit_log($user['uid'], $user['email'], 'SUBTOPIC_CREATED', 'subtopic', $id, "Created subtopic \"{$title}\" in \"{$parentTopic['title']}\"");
    $sel = $pdo->prepare('SELECT * FROM subtopics WHERE id = ? LIMIT 1');
    $sel->execute([$id]);
    iso_json(iso_map_subtopic($sel->fetch() ?: []), 201);
}

function iso_handle_subtopics_update(string $id): never
{
    $user = iso_require_admin();
    if (!iso_is_valid_id($id)) {
        iso_error('Invalid subtopic ID.', 400);
    }

    $pdo = iso_db();
    $sel = $pdo->prepare('SELECT * FROM subtopics WHERE id = ? LIMIT 1');
    $sel->execute([$id]);
    $existing = $sel->fetch();
    if (!$existing) {
        iso_error('Subtopic not found.', 404);
    }

    $body = iso_read_json_body();
    $lessonId = (string)$existing['lessonId'];
    $nextParentId = !empty($existing['parentSubtopicId']) ? (string)$existing['parentSubtopicId'] : null;

    if (array_key_exists('parentSubtopicId', $body)) {
        if (empty($body['parentSubtopicId'])) {
            $nextParentId = null;
        } else {
            $candidate = iso_clean_string($body['parentSubtopicId'], 128);
            if ($candidate === $id) {
                iso_error('A subtopic cannot be its own parent.', 400);
            }
            $allStmt = $pdo->prepare('SELECT id, parentSubtopicId FROM subtopics WHERE lessonId = ?');
            $allStmt->execute([$lessonId]);
            $allById = [];
            foreach ($allStmt->fetchAll() as $s) {
                $allById[(string)$s['id']] = !empty($s['parentSubtopicId']) ? (string)$s['parentSubtopicId'] : null;
            }
            $cursor = $candidate;
            $visited = [];
            while ($cursor !== null && $cursor !== '') {
                if ($cursor === $id || isset($visited[$cursor])) {
                    iso_error('Circular subtopic nesting is not allowed.', 400);
                }
                if (!array_key_exists($cursor, $allById)) {
                    iso_error('Target parent subtopic not found in this topic.', 400);
                }
                $visited[$cursor] = true;
                $cursor = $allById[$cursor];
            }
            $nextParentId = $candidate;
        }
    }

    $nextTitle = array_key_exists('title', $body) ? (iso_clean_string($body['title'], 200) ?: (string)$existing['title']) : (string)$existing['title'];
    $nextSlug = array_key_exists('slug', $body)
        ? iso_ensure_unique_subtopic_slug($lessonId, iso_clean_string($body['slug'], 220) ?: $nextTitle, $id)
        : (string)$existing['slug'];
    $nextDescription = array_key_exists('description', $body) ? iso_clean_string($body['description'], 1000) : (string)($existing['description'] ?? '');
    $nextIcon = array_key_exists('icon', $body) ? iso_clean_string($body['icon'], 60) : (string)$existing['icon'];
    $nextHtml = is_string($body['sanitizedContentHTML'] ?? null)
        ? iso_sanitize_html_basic($body['sanitizedContentHTML'])
        : (string)$existing['sanitizedContentHTML'];
    $nextJson = is_array($body['contentJSON'] ?? null)
        ? json_encode($body['contentJSON'], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)
        : (string)$existing['contentJSON'];
    $nextAttachments = is_array($body['attachments'] ?? null)
        ? json_encode(iso_sanitize_attachment_list($body['attachments']), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)
        : (string)$existing['attachments'];
    $nextSortOrder = array_key_exists('sortOrder', $body) ? (int)$body['sortOrder'] : (int)$existing['sortOrder'];
    $nextStatus = in_array($body['status'] ?? '', ['draft', 'published', 'unpublished'], true)
        ? (string)$body['status']
        : (string)$existing['status'];
    $ts = iso_now_iso();
    $publishedAt = $nextStatus === 'published' ? $ts : ($existing['publishedAt'] ?? null);

    $meaningfulDiff = $nextTitle !== (string)$existing['title']
        || $nextHtml !== (string)$existing['sanitizedContentHTML']
        || $nextStatus !== (string)$existing['status'];
    $shouldRecordVersion = ($body['saveVersion'] ?? false) === true
        || (empty($body['isAutoSave']) && $meaningfulDiff)
        || $nextStatus === 'published';

    $pdo->beginTransaction();
    try {
        $upd = $pdo->prepare(
            'UPDATE subtopics SET
                parentSubtopicId = ?, title = ?, slug = ?, description = ?, contentJSON = ?, sanitizedContentHTML = ?,
                icon = ?, attachments = ?, sortOrder = ?, status = ?, publishedAt = ?, updatedAt = ?
             WHERE id = ?'
        );
        $upd->execute([
            $nextParentId,
            $nextTitle,
            $nextSlug,
            $nextDescription,
            $nextJson,
            $nextHtml,
            $nextIcon,
            $nextAttachments,
            $nextSortOrder,
            $nextStatus,
            $publishedAt,
            $ts,
            $id,
        ]);

        $updL = $pdo->prepare('UPDATE lessons SET updatedAt = ? WHERE id = ?');
        $updL->execute([$ts, $lessonId]);

        if ($shouldRecordVersion) {
            $summary = iso_clean_string($body['changeSummary'] ?? '', 200);
            if ($summary === '') {
                $summary = ($nextStatus === 'published' && ($existing['status'] ?? '') !== 'published')
                    ? 'Published subtopic'
                    : 'Updated subtopic';
            }
            iso_record_content_version([
                'entityType' => 'subtopic',
                'entityId' => $id,
                'title' => $nextTitle,
                'description' => $nextDescription,
                'sanitizedContentHTML' => $nextHtml,
                'contentJSON' => $nextJson,
                'attachments' => $nextAttachments,
                'metadataSnapshot' => [
                    'lessonId' => $lessonId,
                    'parentSubtopicId' => $nextParentId,
                    'slug' => $nextSlug,
                    'icon' => $nextIcon,
                    'sortOrder' => $nextSortOrder,
                ],
                'status' => $nextStatus,
                'changeSummary' => $summary,
                'actorId' => $user['uid'],
                'actorEmail' => $user['email'],
            ]);
        }

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }

    if (empty($body['isAutoSave'])) {
        iso_audit_log($user['uid'], $user['email'], 'SUBTOPIC_UPDATED', 'subtopic', $id, "Updated subtopic \"{$nextTitle}\" ({$nextStatus})");
    }
    $sel->execute([$id]);
    iso_json(iso_map_subtopic($sel->fetch() ?: []));
}

function iso_handle_subtopics_move(string $id): never
{
    $user = iso_require_admin();
    if (!iso_is_valid_id($id)) {
        iso_error('Invalid subtopic ID.', 400);
    }

    $pdo = iso_db();
    $sel = $pdo->prepare('SELECT * FROM subtopics WHERE id = ? LIMIT 1');
    $sel->execute([$id]);
    $existing = $sel->fetch();
    if (!$existing) {
        iso_error('Subtopic not found.', 404);
    }

    $body = iso_read_json_body();
    $targetLessonId = iso_clean_string($body['targetLessonId'] ?? '', 128);
    if (!iso_is_valid_id($targetLessonId)) {
        iso_error('Valid targetLessonId is required.', 400);
    }
    $tStmt = $pdo->prepare('SELECT id, title FROM lessons WHERE id = ? LIMIT 1');
    $tStmt->execute([$targetLessonId]);
    $targetLesson = $tStmt->fetch();
    if (!$targetLesson) {
        iso_error('Target topic not found.', 404);
    }

    $sourceLessonId = (string)$existing['lessonId'];
    $targetParentSubtopicId = !empty($body['targetParentSubtopicId'])
        ? iso_clean_string($body['targetParentSubtopicId'], 128)
        : null;

    if ($targetParentSubtopicId !== null) {
        $tpStmt = $pdo->prepare('SELECT id FROM subtopics WHERE id = ? AND lessonId = ? LIMIT 1');
        $tpStmt->execute([$targetParentSubtopicId, $targetLessonId]);
        if (!$tpStmt->fetch()) {
            iso_error('Target parent subtopic not found in target topic.', 400);
        }
    }

    $srcStmt = $pdo->prepare('SELECT id, parentSubtopicId FROM subtopics WHERE lessonId = ?');
    $srcStmt->execute([$sourceLessonId]);
    $allInSource = $srcStmt->fetchAll();

    $movingIds = [$id => true];
    $added = true;
    while ($added) {
        $added = false;
        foreach ($allInSource as $s) {
            $sid = (string)$s['id'];
            $pid = !empty($s['parentSubtopicId']) ? (string)$s['parentSubtopicId'] : '';
            if ($pid !== '' && isset($movingIds[$pid]) && !isset($movingIds[$sid])) {
                $movingIds[$sid] = true;
                $added = true;
            }
        }
    }
    if ($targetParentSubtopicId !== null && isset($movingIds[$targetParentSubtopicId])) {
        iso_error('Cannot move a subtopic under itself or its own descendant.', 400);
    }

    $ts = iso_now_iso();
    $pdo->beginTransaction();
    try {
        $newSlug = iso_ensure_unique_subtopic_slug($targetLessonId, (string)$existing['slug'], $id);
        $updRoot = $pdo->prepare('UPDATE subtopics SET lessonId = ?, parentSubtopicId = ?, slug = ?, updatedAt = ? WHERE id = ?');
        $updRoot->execute([$targetLessonId, $targetParentSubtopicId, $newSlug, $ts, $id]);

        $updChild = $pdo->prepare('UPDATE subtopics SET lessonId = ?, updatedAt = ? WHERE id = ?');
        foreach (array_keys($movingIds) as $mid) {
            if ($mid !== $id) {
                $updChild->execute([$targetLessonId, $ts, $mid]);
            }
        }
        $updLesson = $pdo->prepare('UPDATE lessons SET updatedAt = ? WHERE id = ?');
        $updLesson->execute([$ts, $sourceLessonId]);
        $updLesson->execute([$ts, $targetLessonId]);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }

    iso_audit_log($user['uid'], $user['email'], 'SUBTOPIC_MOVED', 'subtopic', $id, "Moved \"{$existing['title']}\" to topic \"{$targetLesson['title']}\"");
    $sel->execute([$id]);
    iso_json(iso_map_subtopic($sel->fetch() ?: []));
}

function iso_handle_subtopics_duplicate(string $id): never
{
    $user = iso_require_admin();
    if (!iso_is_valid_id($id)) {
        iso_error('Invalid subtopic ID.', 400);
    }

    $pdo = iso_db();
    $sel = $pdo->prepare('SELECT * FROM subtopics WHERE id = ? LIMIT 1');
    $sel->execute([$id]);
    $existing = $sel->fetch();
    if (!$existing) {
        iso_error('Subtopic not found.', 404);
    }

    $lessonId = (string)$existing['lessonId'];
    $newId = iso_gen_id('sub');
    $newTitle = substr((string)$existing['title'] . ' (Copy)', 0, 200);
    $newSlug = iso_ensure_unique_subtopic_slug($lessonId, (string)$existing['slug'] . '-copy');
    $ts = iso_now_iso();

    $pdo->beginTransaction();
    try {
        $ins = $pdo->prepare(
            "INSERT INTO subtopics (
                id, lessonId, parentSubtopicId, title, slug, description, contentJSON, sanitizedContentHTML,
                icon, attachments, sortOrder, status, publishedAt, createdAt, updatedAt
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', NULL, ?, ?)"
        );
        $ins->execute([
            $newId,
            $lessonId,
            !empty($existing['parentSubtopicId']) ? (string)$existing['parentSubtopicId'] : null,
            $newTitle,
            $newSlug,
            (string)($existing['description'] ?? ''),
            (string)($existing['contentJSON'] ?? '{}'),
            (string)($existing['sanitizedContentHTML'] ?? ''),
            (string)($existing['icon'] ?? 'FileText'),
            (string)($existing['attachments'] ?? '[]'),
            (int)($existing['sortOrder'] ?? 0) + 1,
            $ts,
            $ts,
        ]);
        $updL = $pdo->prepare('UPDATE lessons SET updatedAt = ? WHERE id = ?');
        $updL->execute([$ts, $lessonId]);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }

    iso_audit_log($user['uid'], $user['email'], 'SUBTOPIC_DUPLICATED', 'subtopic', $newId, "Duplicated subtopic \"{$existing['title']}\"");
    $sel->execute([$newId]);
    iso_json(iso_map_subtopic($sel->fetch() ?: []), 201);
}

function iso_handle_subtopics_reorder(string $lessonId): never
{
    $user = iso_require_admin();
    if (!iso_is_valid_id($lessonId)) {
        iso_error('Invalid topic ID.', 400);
    }
    $body = iso_read_json_body();
    $items = is_array($body['items'] ?? null) ? $body['items'] : [];
    if (empty($items)) {
        iso_error('Reorder items array is required.', 400);
    }

    $pdo = iso_db();
    $exStmt = $pdo->prepare('SELECT id FROM subtopics WHERE lessonId = ?');
    $exStmt->execute([$lessonId]);
    $existingIds = [];
    foreach ($exStmt->fetchAll() as $r) {
        $existingIds[(string)$r['id']] = true;
    }

    $ts = iso_now_iso();
    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare('UPDATE subtopics SET parentSubtopicId = ?, sortOrder = ?, updatedAt = ? WHERE id = ? AND lessonId = ?');
        foreach ($items as $raw) {
            if (!is_array($raw)) {
                continue;
            }
            $sid = iso_clean_string($raw['id'] ?? '', 128);
            if (!isset($existingIds[$sid])) {
                continue;
            }
            $parentId = !empty($raw['parentSubtopicId']) ? iso_clean_string($raw['parentSubtopicId'], 128) : null;
            $safeParent = ($parentId !== null && $parentId !== $sid && isset($existingIds[$parentId])) ? $parentId : null;
            $stmt->execute([$safeParent, (int)($raw['sortOrder'] ?? 0), $ts, $sid, $lessonId]);
        }
        $updL = $pdo->prepare('UPDATE lessons SET updatedAt = ? WHERE id = ?');
        $updL->execute([$ts, $lessonId]);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }

    iso_audit_log($user['uid'], $user['email'], 'SUBTOPICS_REORDERED', 'lesson', $lessonId, 'Reordered ' . count($items) . ' outline section(s)');
    iso_json(iso_get_lesson_subtopics_filtered($lessonId, true));
}

function iso_handle_subtopics_delete(string $id): never
{
    $user = iso_require_admin();
    if (!iso_is_valid_id($id)) {
        iso_error('Invalid subtopic ID.', 400);
    }

    $pdo = iso_db();
    $sel = $pdo->prepare('SELECT id, lessonId, title FROM subtopics WHERE id = ? LIMIT 1');
    $sel->execute([$id]);
    $existing = $sel->fetch();
    if (!$existing) {
        iso_error('Subtopic not found.', 404);
    }

    $ts = iso_now_iso();
    $pdo->beginTransaction();
    try {
        $del = $pdo->prepare('DELETE FROM subtopics WHERE id = ?');
        $del->execute([$id]);
        $updL = $pdo->prepare('UPDATE lessons SET updatedAt = ? WHERE id = ?');
        $updL->execute([$ts, $existing['lessonId']]);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }

    iso_audit_log($user['uid'], $user['email'], 'SUBTOPIC_DELETED', 'subtopic', $id, "Deleted subtopic \"{$existing['title']}\"");
    iso_json(['deleted' => true, 'id' => $id]);
}
