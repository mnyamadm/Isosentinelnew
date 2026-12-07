<?php
declare(strict_types=1);

function iso_get_site_settings_obj(): array
{
    $pdo = iso_db();
    $stmt = $pdo->prepare('SELECT data, updatedAt FROM site_settings WHERE id = ? LIMIT 1');
    $stmt->execute(['public']);
    $row = $stmt->fetch();
    $parsed = $row ? iso_json_decode_array($row['data'] ?? '', []) : [];
    return array_merge(
        iso_default_site_settings(),
        $parsed,
        ['updatedAt' => $row['updatedAt'] ?? iso_now_iso()]
    );
}

function iso_map_user_profile(array $row): array
{
    return [
        'uid' => (string)($row['uid'] ?? ''),
        'fullName' => (string)($row['fullName'] ?? ''),
        'email' => (string)($row['email'] ?? ''),
        'photoURL' => (string)($row['photoURL'] ?? ''),
        'role' => (string)($row['role'] ?? 'student'),
        'accountStatus' => (string)($row['accountStatus'] ?? 'active'),
        'bio' => (string)($row['bio'] ?? ''),
        'adminNotes' => (string)($row['adminNotes'] ?? ''),
        'enrolledCourseIds' => iso_json_decode_array($row['enrolledCourseIds'] ?? '[]', []),
        'createdAt' => (string)($row['createdAt'] ?? ''),
        'updatedAt' => (string)($row['updatedAt'] ?? ''),
        'lastLoginAt' => (string)($row['lastLoginAt'] ?? ''),
    ];
}

function iso_map_course(array $row): array
{
    $out = [
        'id' => (string)$row['id'],
        'title' => (string)$row['title'],
        'slug' => (string)$row['slug'],
        'shortDescription' => (string)($row['shortDescription'] ?? ''),
        'description' => (string)($row['description'] ?? ''),
        'categoryIds' => iso_json_decode_array($row['categoryIds'] ?? '[]', []),
        'thumbnailUrl' => (string)($row['thumbnailUrl'] ?? ''),
        'icon' => (string)($row['icon'] ?? 'Shield'),
        'difficulty' => (string)($row['difficulty'] ?? 'Beginner'),
        'instructorId' => (string)($row['instructorId'] ?? ''),
        'instructorName' => (string)($row['instructorName'] ?? ''),
        'learningObjectives' => iso_json_decode_array($row['learningObjectives'] ?? '[]', []),
        'prerequisites' => iso_json_decode_array($row['prerequisites'] ?? '[]', []),
        'estimatedDuration' => (string)($row['estimatedDuration'] ?? '4 Hours'),
        'language' => (string)($row['language'] ?? 'English'),
        'displayOrder' => (int)($row['displayOrder'] ?? 0),
        'seoTitle' => (string)($row['seoTitle'] ?? ''),
        'seoDescription' => (string)($row['seoDescription'] ?? ''),
        'status' => (string)($row['status'] ?? 'draft'),
        'createdAt' => (string)($row['createdAt'] ?? ''),
        'updatedAt' => (string)($row['updatedAt'] ?? ''),
    ];
    if (!empty($row['publishedAt'])) {
        $out['publishedAt'] = (string)$row['publishedAt'];
    }
    return $out;
}

function iso_map_subtopic(array $row): array
{
    $contentJson = iso_json_decode_array($row['contentJSON'] ?? '{}', []);
    $out = [
        'id' => (string)$row['id'],
        'lessonId' => (string)$row['lessonId'],
        'parentSubtopicId' => !empty($row['parentSubtopicId']) ? (string)$row['parentSubtopicId'] : null,
        'title' => (string)$row['title'],
        'slug' => (string)$row['slug'],
        'description' => (string)($row['description'] ?? ''),
        'contentJSON' => $contentJson === [] ? new stdClass() : $contentJson,
        'sanitizedContentHTML' => (string)($row['sanitizedContentHTML'] ?? ''),
        'icon' => (string)($row['icon'] ?? 'FileText'),
        'attachments' => iso_json_decode_array($row['attachments'] ?? '[]', []),
        'sortOrder' => (int)($row['sortOrder'] ?? 0),
        'status' => (string)($row['status'] ?? 'draft'),
        'createdAt' => (string)($row['createdAt'] ?? ''),
        'updatedAt' => (string)($row['updatedAt'] ?? ''),
    ];
    if (!empty($row['publishedAt'])) {
        $out['publishedAt'] = (string)$row['publishedAt'];
    }
    return $out;
}

function iso_get_lesson_subtopics_filtered(string $lessonId, bool $includeUnpublished): array
{
    $pdo = iso_db();
    $stmt = $pdo->prepare('SELECT * FROM subtopics WHERE lessonId = ? ORDER BY sortOrder ASC, createdAt ASC');
    $stmt->execute([$lessonId]);
    $mapped = array_map('iso_map_subtopic', $stmt->fetchAll());
    if ($includeUnpublished) {
        return $mapped;
    }

    $byId = [];
    $publishedIds = [];
    foreach ($mapped as $s) {
        $byId[$s['id']] = $s;
        if ($s['status'] === 'published') {
            $publishedIds[$s['id']] = true;
        }
    }

    $out = [];
    foreach ($mapped as $s) {
        if ($s['status'] !== 'published') {
            continue;
        }
        $cursor = $s['parentSubtopicId'];
        $seen = [];
        $ok = true;
        while ($cursor !== null && $cursor !== '') {
            if (isset($seen[$cursor]) || !isset($publishedIds[$cursor])) {
                $ok = false;
                break;
            }
            $seen[$cursor] = true;
            $cursor = $byId[$cursor]['parentSubtopicId'] ?? null;
        }
        if ($ok) {
            $out[] = $s;
        }
    }
    return $out;
}

function iso_map_lesson(array $row, bool $includeSubtopics = false, bool $includeUnpublished = false): array
{
    $lessonId = (string)$row['id'];
    $subtopicsList = iso_get_lesson_subtopics_filtered($lessonId, $includeUnpublished);
    $contentJson = iso_json_decode_array($row['contentJSON'] ?? '{}', []);

    $out = [
        'id' => $lessonId,
        'courseId' => (string)($row['courseId'] ?? ''),
        'categoryId' => (string)$row['categoryId'],
        'title' => (string)$row['title'],
        'subtitle' => (string)($row['subtitle'] ?? ''),
        'slug' => (string)$row['slug'],
        'description' => (string)($row['description'] ?? ''),
        'introHTML' => (string)($row['introHTML'] ?? ''),
        'coverImage' => (string)($row['coverImage'] ?? ''),
        'difficulty' => (string)($row['difficulty'] ?? 'Intermediate'),
        'seoDescription' => (string)($row['seoDescription'] ?? ''),
        'relatedLessonIds' => iso_json_decode_array($row['relatedLessonIds'] ?? '[]', []),
        'contentJSON' => $contentJson === [] ? new stdClass() : $contentJson,
        'sanitizedContentHTML' => (string)($row['sanitizedContentHTML'] ?? ''),
        'attachments' => iso_json_decode_array($row['attachments'] ?? '[]', []),
        'videoReferences' => iso_json_decode_array($row['videoReferences'] ?? '[]', []),
        'learningObjectives' => iso_json_decode_array($row['learningObjectives'] ?? '[]', []),
        'lessonOrder' => (int)($row['lessonOrder'] ?? 0),
        'estimatedDuration' => (string)($row['estimatedDuration'] ?? '25 mins'),
        'tags' => iso_json_decode_array($row['tags'] ?? '[]', []),
        'icon' => (string)($row['icon'] ?? 'Terminal'),
        'status' => (string)($row['status'] ?? 'draft'),
        'authorId' => (string)($row['authorId'] ?? ''),
        'authorName' => (string)($row['authorName'] ?? ''),
        'subtopicCount' => count($subtopicsList),
        'createdAt' => (string)($row['createdAt'] ?? ''),
        'updatedAt' => (string)($row['updatedAt'] ?? ''),
    ];
    if ($includeSubtopics) {
        $out['subtopics'] = $subtopicsList;
    }
    if (!empty($row['publishedAt'])) {
        $out['publishedAt'] = (string)$row['publishedAt'];
    }
    return $out;
}

function iso_ensure_unique_lesson_slug(string $requestedSlug, ?string $excludeId = null): string
{
    $pdo = iso_db();
    $base = iso_slugify($requestedSlug);
    $candidate = $base;
    $counter = 2;
    while (true) {
        if ($excludeId !== null) {
            $stmt = $pdo->prepare('SELECT id FROM lessons WHERE slug = ? AND id != ? LIMIT 1');
            $stmt->execute([$candidate, $excludeId]);
        } else {
            $stmt = $pdo->prepare('SELECT id FROM lessons WHERE slug = ? LIMIT 1');
            $stmt->execute([$candidate]);
        }
        if (!$stmt->fetch()) {
            return $candidate;
        }
        $candidate = substr($base, 0, 125) . '-' . $counter;
        $counter++;
    }
}

function iso_ensure_unique_subtopic_slug(string $lessonId, string $requestedSlug, ?string $excludeId = null): string
{
    $pdo = iso_db();
    $base = iso_slugify($requestedSlug);
    $candidate = $base;
    $counter = 2;
    while (true) {
        if ($excludeId !== null) {
            $stmt = $pdo->prepare('SELECT id FROM subtopics WHERE lessonId = ? AND slug = ? AND id != ? LIMIT 1');
            $stmt->execute([$lessonId, $candidate, $excludeId]);
        } else {
            $stmt = $pdo->prepare('SELECT id FROM subtopics WHERE lessonId = ? AND slug = ? LIMIT 1');
            $stmt->execute([$lessonId, $candidate]);
        }
        if (!$stmt->fetch()) {
            return $candidate;
        }
        $candidate = substr($base, 0, 125) . '-' . $counter;
        $counter++;
    }
}

function iso_record_content_version(array $params): int
{
    $pdo = iso_db();
    $maxStmt = $pdo->prepare('SELECT COALESCE(MAX(versionNumber), 0) AS maxVer FROM content_versions WHERE entityType = ? AND entityId = ?');
    $maxStmt->execute([$params['entityType'], $params['entityId']]);
    $maxRow = $maxStmt->fetch();
    $nextVersion = (int)($maxRow['maxVer'] ?? 0) + 1;

    $stmt = $pdo->prepare(
        'INSERT INTO content_versions (
            id, entityType, entityId, versionNumber, title, subtitle, description, introHTML,
            sanitizedContentHTML, contentJSON, attachments, metadataSnapshot, status, changeSummary,
            createdBy, createdByEmail, createdAt
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    $stmt->execute([
        iso_gen_id('ver'),
        $params['entityType'],
        $params['entityId'],
        $nextVersion,
        iso_clean_string($params['title'] ?? '', 200),
        iso_clean_string($params['subtitle'] ?? '', 240),
        iso_clean_string($params['description'] ?? '', 1000),
        (string)($params['introHTML'] ?? ''),
        (string)($params['sanitizedContentHTML'] ?? ''),
        (string)($params['contentJSON'] ?? '{}'),
        (string)($params['attachments'] ?? '[]'),
        json_encode($params['metadataSnapshot'] ?? new stdClass(), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
        iso_clean_string($params['status'] ?? 'draft', 30) ?: 'draft',
        iso_clean_string($params['changeSummary'] ?? '', 240),
        (string)($params['actorId'] ?? ''),
        (string)($params['actorEmail'] ?? ''),
        iso_now_iso(),
    ]);

    return $nextVersion;
}

function iso_prune_deleted_ids_from_progress(array $removedLessonIds, array $removedAssessmentIds = []): int
{
    $removedLessonSet = array_flip($removedLessonIds);
    $removedQuizSet = array_flip(array_merge($removedLessonIds, $removedAssessmentIds));
    if (empty($removedLessonSet) && empty($removedQuizSet)) {
        return 0;
    }

    $pdo = iso_db();
    $rows = $pdo->query('SELECT id, completedLessonIds, passedAssessmentIds FROM student_progress')->fetchAll();
    $upd = $pdo->prepare('UPDATE student_progress SET completedLessonIds = ?, passedAssessmentIds = ?, updatedAt = ? WHERE id = ?');
    $ts = iso_now_iso();
    $updatedCount = 0;

    foreach ($rows as $row) {
        $prevCompleted = iso_json_decode_array($row['completedLessonIds'] ?? '[]', []);
        $prevPassed = iso_json_decode_array($row['passedAssessmentIds'] ?? '[]', []);

        $nextCompleted = array_values(array_unique(array_filter(
            $prevCompleted,
            static fn(mixed $cid): bool => is_string($cid) && !isset($removedLessonSet[$cid])
        )));
        $nextPassed = array_values(array_unique(array_filter(
            $prevPassed,
            static fn(mixed $qid): bool => is_string($qid) && !isset($removedQuizSet[$qid])
        )));

        if (count($nextCompleted) !== count($prevCompleted) || count($nextPassed) !== count($prevPassed)) {
            $upd->execute([json_encode($nextCompleted), json_encode($nextPassed), $ts, $row['id']]);
            $updatedCount++;
        }
    }

    return $updatedCount;
}

function iso_map_video(array $row): array
{
    return [
        'id' => (string)$row['id'],
        'title' => (string)$row['title'],
        'description' => (string)($row['description'] ?? ''),
        'courseId' => (string)($row['courseId'] ?? ''),
        'categoryId' => (string)($row['categoryId'] ?? ''),
        'videoUrl' => (string)$row['videoUrl'],
        'storagePath' => (string)($row['storagePath'] ?? ''),
        'thumbnailUrl' => (string)($row['thumbnailUrl'] ?? ''),
        'duration' => (string)($row['duration'] ?? '10:00'),
        'tags' => iso_json_decode_array($row['tags'] ?? '[]', []),
        'displayOrder' => (int)($row['displayOrder'] ?? 0),
        'status' => (string)($row['status'] ?? 'draft'),
        'createdAt' => (string)($row['createdAt'] ?? ''),
        'updatedAt' => (string)($row['updatedAt'] ?? ''),
    ];
}

function iso_map_category(array $row): array
{
    $row['displayOrder'] = (int)($row['displayOrder'] ?? 0);
    return $row;
}

function iso_map_media(array $row): array
{
    $row['size'] = (int)($row['size'] ?? 0);
    return $row;
}
