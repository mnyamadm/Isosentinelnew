<?php
declare(strict_types=1);

function iso_handle_lessons_list(): never
{
    $user = iso_optional_auth();
    $isAdminScope = $user !== null && (($_GET['scope'] ?? '') === 'all');
    $pdo = iso_db();

    if ($isAdminScope) {
        $rows = $pdo->query('SELECT * FROM lessons ORDER BY lessonOrder ASC, updatedAt DESC, createdAt DESC')->fetchAll();
    } else {
        $rows = $pdo->query("SELECT * FROM lessons WHERE status = 'published' ORDER BY lessonOrder ASC, publishedAt DESC, createdAt DESC")->fetchAll();
    }

    $mapped = array_map(
        static fn(array $r): array => iso_map_lesson($r, false, $isAdminScope),
        $rows
    );
    iso_json($mapped);
}

function iso_handle_topics_search(): never
{
    $user = iso_optional_auth();
    $isAdminScope = $user !== null && (($_GET['scope'] ?? '') === 'all');

    $q = strtolower(iso_clean_string($_GET['q'] ?? '', 200));
    $statusFilter = strtolower(iso_clean_string($_GET['status'] ?? '', 30));
    $categoryId = iso_clean_string($_GET['categoryId'] ?? '', 128);
    $difficulty = iso_clean_string($_GET['difficulty'] ?? '', 40);
    $recentDays = max(0, (int)($_GET['recentDays'] ?? 0));
    $sort = iso_clean_string($_GET['sort'] ?? '', 40) ?: 'updated_desc';
    $page = max(1, (int)($_GET['page'] ?? 1));
    $limit = min(50, max(1, (int)($_GET['limit'] ?? 12)));

    $pdo = iso_db();
    $catRows = $pdo->query('SELECT id, name FROM categories')->fetchAll();
    $catMap = [];
    foreach ($catRows as $c) {
        $catMap[(string)$c['id']] = (string)$c['name'];
    }

    $rows = $isAdminScope
        ? $pdo->query('SELECT * FROM lessons')->fetchAll()
        : $pdo->query("SELECT * FROM lessons WHERE status = 'published'")->fetchAll();

    $cutoffIso = $recentDays > 0 ? gmdate('Y-m-d\TH:i:s.000\Z', time() - ($recentDays * 86400)) : null;

    $enriched = [];
    foreach ($rows as $row) {
        $lesson = iso_map_lesson($row, true, $isAdminScope);
        $categoryName = $catMap[$lesson['categoryId']] ?? '';

        if ($isAdminScope && $statusFilter !== '' && $statusFilter !== 'all' && $lesson['status'] !== $statusFilter) {
            continue;
        }
        if ($categoryId !== '' && $categoryId !== 'all' && $lesson['categoryId'] !== $categoryId) {
            continue;
        }
        if ($difficulty !== '' && $difficulty !== 'all' && $lesson['difficulty'] !== $difficulty) {
            continue;
        }
        if ($cutoffIso !== null && ($lesson['updatedAt'] ?: $lesson['createdAt']) < $cutoffIso) {
            continue;
        }
        if ($q !== '') {
            $subParts = [];
            foreach (($lesson['subtopics'] ?? []) as $s) {
                $subParts[] = $s['title'] . ' ' . $s['description'] . ' ' . iso_strip_html_tags((string)$s['sanitizedContentHTML']);
            }
            $haystack = strtolower(implode(' ', [
                $lesson['title'],
                $lesson['subtitle'],
                $lesson['description'],
                $categoryName,
                implode(' ', $lesson['tags']),
                iso_strip_html_tags((string)$lesson['introHTML']),
                iso_strip_html_tags((string)$lesson['sanitizedContentHTML']),
                implode(' ', $subParts),
            ]));
            if (!str_contains($haystack, $q)) {
                continue;
            }
        }
        $enriched[] = $lesson;
    }

    usort($enriched, static function (array $la, array $lb) use ($sort): int {
        return match ($sort) {
            'created_desc' => strcmp((string)($lb['createdAt'] ?? ''), (string)($la['createdAt'] ?? '')),
            'published_desc' => strcmp((string)($lb['publishedAt'] ?? ''), (string)($la['publishedAt'] ?? '')),
            'title_asc' => strcmp((string)$la['title'], (string)$lb['title']),
            'status' => strcmp((string)$la['status'], (string)$lb['status']) ?: strcmp((string)($lb['updatedAt'] ?? ''), (string)($la['updatedAt'] ?? '')),
            default => strcmp((string)($lb['updatedAt'] ?? ''), (string)($la['updatedAt'] ?? '')),
        };
    });

    $total = count($enriched);
    $totalPages = max(1, (int)ceil($total / $limit));
    $safePage = min($page, $totalPages);
    $offset = ($safePage - 1) * $limit;
    $items = array_slice($enriched, $offset, $limit);

    iso_json([
        'items' => $items,
        'total' => $total,
        'page' => $safePage,
        'limit' => $limit,
        'totalPages' => $totalPages,
    ]);
}

function iso_handle_lessons_get(string $id): never
{
    if (!iso_is_valid_id($id)) {
        iso_error('Invalid lesson identifier.', 400);
    }
    $user = iso_optional_auth();
    $isAdmin = $user !== null;

    $stmt = iso_db()->prepare('SELECT * FROM lessons WHERE id = ? OR slug = ? LIMIT 1');
    $stmt->execute([$id, $id]);
    $row = $stmt->fetch();
    if (!$row || (($row['status'] ?? '') !== 'published' && !$isAdmin)) {
        iso_error('Lesson not found.', 404);
    }

    iso_json(iso_map_lesson($row, true, $isAdmin));
}

function iso_handle_lessons_create(): never
{
    $user = iso_require_admin();
    $body = iso_read_json_body();

    $title = iso_clean_string($body['title'] ?? '', 200);
    $categoryId = iso_clean_string($body['categoryId'] ?? '', 128);
    if ($title === '' || $categoryId === '') {
        iso_error('Lesson title and categoryId are required.', 400);
    }

    $pdo = iso_db();
    $catStmt = $pdo->prepare('SELECT id FROM categories WHERE id = ? LIMIT 1');
    $catStmt->execute([$categoryId]);
    if (!$catStmt->fetch()) {
        iso_error('Selected category does not exist.', 400);
    }

    $requestedSlug = iso_clean_string($body['slug'] ?? '', 220);
    if ($requestedSlug !== '') {
        $finalSlug = iso_slugify($requestedSlug);
        $chk = $pdo->prepare('SELECT id FROM lessons WHERE slug = ? LIMIT 1');
        $chk->execute([$finalSlug]);
        if ($chk->fetch()) {
            iso_error("Slug \"{$finalSlug}\" is already in use by another topic.", 409);
        }
    } else {
        $finalSlug = iso_ensure_unique_lesson_slug($title);
    }

    $coverImage = iso_clean_string($body['coverImage'] ?? '', 1200);
    if ($coverImage !== '' && !iso_is_safe_http_url($coverImage)) {
        iso_error('Cover image must be a valid HTTP/HTTPS or uploaded URL.', 400);
    }

    $id = iso_is_valid_id($body['id'] ?? null) ? (string)$body['id'] : iso_gen_id('lsn');
    $status = in_array($body['status'] ?? '', ['draft', 'published', 'unpublished'], true) ? (string)$body['status'] : 'draft';
    $difficulty = in_array($body['difficulty'] ?? '', ['Beginner', 'Intermediate', 'Advanced', 'Expert'], true)
        ? (string)$body['difficulty']
        : 'Intermediate';
    $rawHtml = is_string($body['sanitizedContentHTML'] ?? null) ? $body['sanitizedContentHTML'] : '';
    $rawIntro = is_string($body['introHTML'] ?? null) ? $body['introHTML'] : '';
    $sanitizedHtml = iso_sanitize_html_basic($rawHtml);
    $sanitizedIntro = iso_sanitize_html_basic($rawIntro);
    $contentJsonStr = is_array($body['contentJSON'] ?? null)
        ? json_encode($body['contentJSON'], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)
        : '{}';
    $attachmentsStr = json_encode(iso_sanitize_attachment_list($body['attachments'] ?? []), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    $tagsArr = iso_clean_string_array($body['tags'] ?? [], 20, 60);
    $relatedArr = iso_clean_string_array($body['relatedLessonIds'] ?? [], 12, 128);
    $icon = iso_clean_string($body['icon'] ?? '', 60) ?: 'Terminal';
    $subtitle = iso_clean_string($body['subtitle'] ?? '', 240);
    $description = iso_clean_string($body['description'] ?? '', 1000);
    $seoDescription = iso_clean_string($body['seoDescription'] ?? '', 320);
    $estimatedDuration = iso_clean_string($body['estimatedDuration'] ?? '', 60) ?: '25 mins';
    $ts = iso_now_iso();

    $pdo->beginTransaction();
    try {
        $ins = $pdo->prepare(
            'INSERT INTO lessons (
                id, courseId, categoryId, title, subtitle, slug, description, introHTML, coverImage, difficulty, seoDescription, relatedLessonIds,
                contentJSON, sanitizedContentHTML, attachments, videoReferences, learningObjectives, lessonOrder,
                estimatedDuration, tags, icon, status, authorId, authorName, publishedAt, createdAt, updatedAt
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $ins->execute([
            $id,
            iso_clean_string($body['courseId'] ?? '', 128),
            $categoryId,
            $title,
            $subtitle,
            $finalSlug,
            $description,
            $sanitizedIntro,
            $coverImage,
            $difficulty,
            $seoDescription,
            json_encode($relatedArr),
            $contentJsonStr,
            $sanitizedHtml,
            $attachmentsStr,
            json_encode(iso_clean_string_array($body['videoReferences'] ?? [], 20, 128)),
            json_encode(iso_clean_string_array($body['learningObjectives'] ?? [], 20, 300)),
            (int)($body['lessonOrder'] ?? 0),
            $estimatedDuration,
            json_encode($tagsArr),
            $icon,
            $status,
            $user['uid'],
            iso_clean_string($body['authorName'] ?? '', 120) ?: $user['name'],
            $status === 'published' ? $ts : null,
            $ts,
            $ts,
        ]);

        if (($body['saveVersion'] ?? true) !== false && empty($body['isAutoSave'])) {
            iso_record_content_version([
                'entityType' => 'lesson',
                'entityId' => $id,
                'title' => $title,
                'subtitle' => $subtitle,
                'description' => $description,
                'introHTML' => $sanitizedIntro,
                'sanitizedContentHTML' => $sanitizedHtml,
                'contentJSON' => $contentJsonStr,
                'attachments' => $attachmentsStr,
                'metadataSnapshot' => [
                    'categoryId' => $categoryId,
                    'slug' => $finalSlug,
                    'icon' => $icon,
                    'coverImage' => $coverImage,
                    'difficulty' => $difficulty,
                    'estimatedDuration' => $estimatedDuration,
                    'tags' => $tagsArr,
                    'seoDescription' => $seoDescription,
                ],
                'status' => $status,
                'changeSummary' => $status === 'published' ? 'Initial published release' : 'Created topic draft',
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

    iso_audit_log($user['uid'], $user['email'], 'LESSON_CREATED', 'lesson', $id, "Created topic \"{$title}\" ({$status})");
    $sel = $pdo->prepare('SELECT * FROM lessons WHERE id = ? LIMIT 1');
    $sel->execute([$id]);
    iso_json(iso_map_lesson($sel->fetch() ?: [], true, true), 201);
}

function iso_handle_lessons_update(string $id): never
{
    $user = iso_require_admin();
    if (!iso_is_valid_id($id)) {
        iso_error('Invalid lesson ID.', 400);
    }

    $pdo = iso_db();
    $sel = $pdo->prepare('SELECT * FROM lessons WHERE id = ? LIMIT 1');
    $sel->execute([$id]);
    $existing = $sel->fetch();
    if (!$existing) {
        iso_error('Lesson not found.', 404);
    }

    $body = iso_read_json_body();
    $nextCategoryId = array_key_exists('categoryId', $body)
        ? iso_clean_string($body['categoryId'], 128)
        : (string)$existing['categoryId'];
    if (array_key_exists('categoryId', $body)) {
        $catChk = $pdo->prepare('SELECT id FROM categories WHERE id = ? LIMIT 1');
        $catChk->execute([$nextCategoryId]);
        if (!$catChk->fetch()) {
            iso_error('Selected category does not exist.', 400);
        }
    }

    $nextSlug = (string)$existing['slug'];
    if (array_key_exists('slug', $body)) {
        $candidateSlug = iso_slugify(iso_clean_string($body['slug'], 220) ?: (string)$existing['title']);
        $slugChk = $pdo->prepare('SELECT id FROM lessons WHERE slug = ? AND id != ? LIMIT 1');
        $slugChk->execute([$candidateSlug, $id]);
        if ($slugChk->fetch()) {
            iso_error("Slug \"{$candidateSlug}\" is already in use by another topic.", 409);
        }
        $nextSlug = $candidateSlug;
    }

    $nextCoverImage = (string)($existing['coverImage'] ?? '');
    if (array_key_exists('coverImage', $body)) {
        $candidate = iso_clean_string($body['coverImage'], 1200);
        if ($candidate !== '' && !iso_is_safe_http_url($candidate)) {
            iso_error('Cover image must be a valid HTTP/HTTPS or uploaded URL.', 400);
        }
        $nextCoverImage = $candidate;
    }

    $nextStatus = in_array($body['status'] ?? '', ['draft', 'published', 'unpublished'], true)
        ? (string)$body['status']
        : (string)$existing['status'];
    $nextDifficulty = in_array($body['difficulty'] ?? '', ['Beginner', 'Intermediate', 'Advanced', 'Expert'], true)
        ? (string)$body['difficulty']
        : (string)($existing['difficulty'] ?? 'Intermediate');
    $nextTitle = array_key_exists('title', $body) ? (iso_clean_string($body['title'], 200) ?: (string)$existing['title']) : (string)$existing['title'];
    $nextSubtitle = array_key_exists('subtitle', $body) ? iso_clean_string($body['subtitle'], 240) : (string)($existing['subtitle'] ?? '');
    $nextDescription = array_key_exists('description', $body) ? iso_clean_string($body['description'], 1000) : (string)($existing['description'] ?? '');
    $nextIntro = is_string($body['introHTML'] ?? null) ? iso_sanitize_html_basic($body['introHTML']) : (string)($existing['introHTML'] ?? '');
    $nextHtml = is_string($body['sanitizedContentHTML'] ?? null) ? iso_sanitize_html_basic($body['sanitizedContentHTML']) : (string)$existing['sanitizedContentHTML'];
    $nextJson = is_array($body['contentJSON'] ?? null)
        ? json_encode($body['contentJSON'], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)
        : (string)$existing['contentJSON'];
    $nextAttachments = is_array($body['attachments'] ?? null)
        ? json_encode(iso_sanitize_attachment_list($body['attachments']), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)
        : (string)$existing['attachments'];
    $nextTags = array_key_exists('tags', $body)
        ? json_encode(iso_clean_string_array($body['tags'], 20, 60))
        : (string)$existing['tags'];
    $nextRelated = array_key_exists('relatedLessonIds', $body)
        ? json_encode(array_values(array_filter(iso_clean_string_array($body['relatedLessonIds'], 12, 128), static fn(string $r): bool => $r !== $id)))
        : (string)($existing['relatedLessonIds'] ?? '[]');
    $nextSeoDescription = array_key_exists('seoDescription', $body)
        ? iso_clean_string($body['seoDescription'], 320)
        : (string)($existing['seoDescription'] ?? '');
    $nextEstimatedDuration = array_key_exists('estimatedDuration', $body)
        ? iso_clean_string($body['estimatedDuration'], 60)
        : (string)$existing['estimatedDuration'];
    $nextIcon = array_key_exists('icon', $body) ? iso_clean_string($body['icon'], 60) : (string)$existing['icon'];

    $ts = iso_now_iso();
    $publishedAt = $nextStatus === 'published' ? $ts : ($existing['publishedAt'] ?? null);

    $meaningfulDiff = $nextTitle !== (string)$existing['title']
        || $nextHtml !== (string)$existing['sanitizedContentHTML']
        || $nextIntro !== (string)($existing['introHTML'] ?? '')
        || $nextStatus !== (string)$existing['status'];

    $shouldRecordVersion = ($body['saveVersion'] ?? false) === true
        || (empty($body['isAutoSave']) && $meaningfulDiff)
        || $nextStatus === 'published';

    $pdo->beginTransaction();
    try {
        $upd = $pdo->prepare(
            'UPDATE lessons SET
                courseId = ?, categoryId = ?, title = ?, subtitle = ?, slug = ?, description = ?,
                introHTML = ?, coverImage = ?, difficulty = ?, seoDescription = ?, relatedLessonIds = ?,
                contentJSON = ?, sanitizedContentHTML = ?, attachments = ?, videoReferences = ?,
                learningObjectives = ?, lessonOrder = ?, estimatedDuration = ?, tags = ?, icon = ?,
                status = ?, publishedAt = ?, updatedAt = ?
             WHERE id = ?'
        );
        $upd->execute([
            array_key_exists('courseId', $body) ? iso_clean_string($body['courseId'], 128) : (string)$existing['courseId'],
            $nextCategoryId,
            $nextTitle,
            $nextSubtitle,
            $nextSlug,
            $nextDescription,
            $nextIntro,
            $nextCoverImage,
            $nextDifficulty,
            $nextSeoDescription,
            $nextRelated,
            $nextJson,
            $nextHtml,
            $nextAttachments,
            array_key_exists('videoReferences', $body)
                ? json_encode(iso_clean_string_array($body['videoReferences'], 20, 128))
                : (string)$existing['videoReferences'],
            array_key_exists('learningObjectives', $body)
                ? json_encode(iso_clean_string_array($body['learningObjectives'], 20, 300))
                : (string)$existing['learningObjectives'],
            array_key_exists('lessonOrder', $body) ? (int)$body['lessonOrder'] : (int)$existing['lessonOrder'],
            $nextEstimatedDuration,
            $nextTags,
            $nextIcon,
            $nextStatus,
            $publishedAt,
            $ts,
            $id,
        ]);

        if ($shouldRecordVersion) {
            $summary = iso_clean_string($body['changeSummary'] ?? '', 200);
            if ($summary === '') {
                $summary = ($nextStatus === 'published' && ($existing['status'] ?? '') !== 'published')
                    ? 'Published topic live'
                    : ($nextStatus === 'unpublished' ? 'Unpublished topic' : 'Updated topic content');
            }
            iso_record_content_version([
                'entityType' => 'lesson',
                'entityId' => $id,
                'title' => $nextTitle,
                'subtitle' => $nextSubtitle,
                'description' => $nextDescription,
                'introHTML' => $nextIntro,
                'sanitizedContentHTML' => $nextHtml,
                'contentJSON' => $nextJson,
                'attachments' => $nextAttachments,
                'metadataSnapshot' => [
                    'categoryId' => $nextCategoryId,
                    'slug' => $nextSlug,
                    'icon' => $nextIcon,
                    'coverImage' => $nextCoverImage,
                    'difficulty' => $nextDifficulty,
                    'estimatedDuration' => $nextEstimatedDuration,
                    'seoDescription' => $nextSeoDescription,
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
        iso_audit_log($user['uid'], $user['email'], 'LESSON_UPDATED', 'lesson', $id, "Updated topic \"{$nextTitle}\" ({$nextStatus})");
    }
    $sel->execute([$id]);
    iso_json(iso_map_lesson($sel->fetch() ?: [], true, true));
}

function iso_handle_lessons_duplicate(string $id): never
{
    $user = iso_require_admin();
    if (!iso_is_valid_id($id)) {
        iso_error('Invalid lesson ID.', 400);
    }

    $pdo = iso_db();
    $sel = $pdo->prepare('SELECT * FROM lessons WHERE id = ? LIMIT 1');
    $sel->execute([$id]);
    $existing = $sel->fetch();
    if (!$existing) {
        iso_error('Lesson not found.', 404);
    }

    $newId = iso_gen_id('lsn');
    $newTitle = substr((string)$existing['title'] . ' (Copy)', 0, 200);
    $newSlug = iso_ensure_unique_lesson_slug((string)$existing['slug'] . '-copy');
    $ts = iso_now_iso();

    $pdo->beginTransaction();
    try {
        $ins = $pdo->prepare(
            "INSERT INTO lessons (
                id, courseId, categoryId, title, subtitle, slug, description, introHTML, coverImage, difficulty, seoDescription, relatedLessonIds,
                contentJSON, sanitizedContentHTML, attachments, videoReferences, learningObjectives, lessonOrder,
                estimatedDuration, tags, icon, status, authorId, authorName, publishedAt, createdAt, updatedAt
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, NULL, ?, ?)"
        );
        $ins->execute([
            $newId,
            (string)($existing['courseId'] ?? ''),
            (string)$existing['categoryId'],
            $newTitle,
            (string)($existing['subtitle'] ?? ''),
            $newSlug,
            (string)($existing['description'] ?? ''),
            (string)($existing['introHTML'] ?? ''),
            (string)($existing['coverImage'] ?? ''),
            (string)($existing['difficulty'] ?? 'Intermediate'),
            (string)($existing['seoDescription'] ?? ''),
            (string)($existing['relatedLessonIds'] ?? '[]'),
            (string)($existing['contentJSON'] ?? '{}'),
            (string)($existing['sanitizedContentHTML'] ?? ''),
            (string)($existing['attachments'] ?? '[]'),
            (string)($existing['videoReferences'] ?? '[]'),
            (string)($existing['learningObjectives'] ?? '[]'),
            (int)($existing['lessonOrder'] ?? 0) + 1,
            (string)($existing['estimatedDuration'] ?? '25 mins'),
            (string)($existing['tags'] ?? '[]'),
            (string)($existing['icon'] ?? 'Terminal'),
            $user['uid'],
            $user['name'],
            $ts,
            $ts,
        ]);

        $subStmt = $pdo->prepare('SELECT * FROM subtopics WHERE lessonId = ? ORDER BY sortOrder ASC, createdAt ASC');
        $subStmt->execute([$id]);
        $subs = $subStmt->fetchAll();

        $idMap = [];
        foreach ($subs as $s) {
            $idMap[(string)$s['id']] = iso_gen_id('sub');
        }

        $inserted = [];
        $remaining = $subs;
        $insSub = $pdo->prepare(
            "INSERT INTO subtopics (
                id, lessonId, parentSubtopicId, title, slug, description, contentJSON, sanitizedContentHTML,
                icon, attachments, sortOrder, status, publishedAt, createdAt, updatedAt
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', NULL, ?, ?)"
        );

        while (!empty($remaining)) {
            $nextBatch = array_values(array_filter(
                $remaining,
                static fn(array $s): bool => empty($s['parentSubtopicId']) || isset($inserted[(string)$s['parentSubtopicId']])
            ));
            $batch = !empty($nextBatch) ? $nextBatch : $remaining;
            foreach ($batch as $s) {
                $oldSubId = (string)$s['id'];
                $mappedId = $idMap[$oldSubId];
                $oldParent = !empty($s['parentSubtopicId']) ? (string)$s['parentSubtopicId'] : null;
                $mappedParent = $oldParent ? ($idMap[$oldParent] ?? null) : null;
                $insSub->execute([
                    $mappedId,
                    $newId,
                    $mappedParent,
                    (string)$s['title'],
                    (string)$s['slug'],
                    (string)($s['description'] ?? ''),
                    (string)($s['contentJSON'] ?? '{}'),
                    (string)($s['sanitizedContentHTML'] ?? ''),
                    (string)($s['icon'] ?? 'FileText'),
                    (string)($s['attachments'] ?? '[]'),
                    (int)($s['sortOrder'] ?? 0),
                    $ts,
                    $ts,
                ]);
                $inserted[$oldSubId] = true;
            }
            $remaining = array_values(array_filter(
                $remaining,
                static fn(array $s): bool => !isset($inserted[(string)$s['id']])
            ));
            if (empty($nextBatch)) {
                break;
            }
        }

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }

    iso_audit_log($user['uid'], $user['email'], 'LESSON_DUPLICATED', 'lesson', $newId, "Duplicated topic \"{$existing['title']}\"");
    $sel->execute([$newId]);
    iso_json(iso_map_lesson($sel->fetch() ?: [], true, true), 201);
}

function iso_handle_lessons_delete(string $id): never
{
    $user = iso_require_admin();
    if (!iso_is_valid_id($id)) {
        iso_error('Invalid lesson ID.', 400);
    }

    $pdo = iso_db();
    $cleanedProgressRows = 0;

    $pdo->beginTransaction();
    try {
        // Delete child subtopics safely (leaf-first or FK cascade)
        $delSub = $pdo->prepare('DELETE FROM subtopics WHERE lessonId = ?');
        $delSub->execute([$id]);

        $delVer = $pdo->prepare("DELETE FROM content_versions WHERE entityType = 'lesson' AND entityId = ?");
        $delVer->execute([$id]);

        $relStmt = $pdo->prepare('SELECT id, relatedLessonIds FROM lessons WHERE id != ?');
        $relStmt->execute([$id]);
        $updRel = $pdo->prepare('UPDATE lessons SET relatedLessonIds = ? WHERE id = ?');
        foreach ($relStmt->fetchAll() as $row) {
            $rel = iso_json_decode_array($row['relatedLessonIds'] ?? '[]', []);
            if (in_array($id, $rel, true)) {
                $nextRel = array_values(array_filter($rel, static fn(mixed $rid): bool => $rid !== $id));
                $updRel->execute([json_encode($nextRel), $row['id']]);
            }
        }

        $cleanedProgressRows = iso_prune_deleted_ids_from_progress([$id]);
        $delLesson = $pdo->prepare('DELETE FROM lessons WHERE id = ?');
        $delLesson->execute([$id]);

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }

    iso_audit_log(
        $user['uid'],
        $user['email'],
        'LESSON_DELETED',
        'lesson',
        $id,
        "Deleted topic, child subtopics, and cleaned {$cleanedProgressRows} progress record(s)"
    );
    iso_json(['deleted' => true, 'id' => $id, 'cleanedProgressRows' => $cleanedProgressRows]);
}
