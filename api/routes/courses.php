<?php
declare(strict_types=1);

function iso_handle_courses_list(): never
{
    $user = iso_optional_auth();
    $pdo = iso_db();
    $scope = (string)($_GET['scope'] ?? '');

    if ($user !== null && $scope === 'all') {
        $rows = $pdo->query('SELECT * FROM courses ORDER BY displayOrder ASC, createdAt DESC')->fetchAll();
    } else {
        $rows = $pdo->query("SELECT * FROM courses WHERE status = 'published' ORDER BY displayOrder ASC, createdAt DESC")->fetchAll();
    }
    iso_json(array_map('iso_map_course', $rows));
}

function iso_handle_courses_create(): never
{
    $user = iso_require_admin();
    $body = iso_read_json_body();
    $title = iso_clean_string($body['title'] ?? '', 160);
    if ($title === '') {
        iso_error('Course title is required.', 400);
    }

    $id = iso_is_valid_id($body['id'] ?? null) ? (string)$body['id'] : iso_gen_id('crs');
    $status = in_array($body['status'] ?? '', ['draft', 'published', 'archived'], true) ? (string)$body['status'] : 'draft';
    $difficulty = in_array($body['difficulty'] ?? '', ['Beginner', 'Intermediate', 'Advanced', 'Expert'], true)
        ? (string)$body['difficulty']
        : 'Beginner';
    $ts = iso_now_iso();

    $pdo = iso_db();
    $stmt = $pdo->prepare(
        'INSERT INTO courses (
            id, title, slug, shortDescription, description, categoryIds, thumbnailUrl, icon,
            difficulty, instructorId, instructorName, learningObjectives, prerequisites,
            estimatedDuration, language, displayOrder, seoTitle, seoDescription, status, publishedAt, createdAt, updatedAt
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    $stmt->execute([
        $id,
        $title,
        iso_clean_string($body['slug'] ?? '', 180) ?: iso_slugify($title),
        iso_clean_string($body['shortDescription'] ?? '', 400),
        iso_clean_string($body['description'] ?? '', 8000),
        json_encode(iso_clean_string_array($body['categoryIds'] ?? [], 20, 128)),
        iso_clean_string($body['thumbnailUrl'] ?? '', 1000),
        iso_clean_string($body['icon'] ?? '', 60) ?: 'Shield',
        $difficulty,
        $user['uid'],
        iso_clean_string($body['instructorName'] ?? '', 120) ?: $user['name'],
        json_encode(iso_clean_string_array($body['learningObjectives'] ?? [], 25, 300)),
        json_encode(iso_clean_string_array($body['prerequisites'] ?? [], 25, 300)),
        iso_clean_string($body['estimatedDuration'] ?? '', 80) ?: '4 Hours',
        iso_clean_string($body['language'] ?? '', 60) ?: 'English',
        (int)($body['displayOrder'] ?? 0),
        iso_clean_string($body['seoTitle'] ?? '', 160),
        iso_clean_string($body['seoDescription'] ?? '', 320),
        $status,
        $status === 'published' ? $ts : null,
        $ts,
        $ts,
    ]);

    iso_audit_log($user['uid'], $user['email'], 'COURSE_CREATED', 'course', $id, "Created course \"{$title}\" ({$status})");
    $sel = $pdo->prepare('SELECT * FROM courses WHERE id = ? LIMIT 1');
    $sel->execute([$id]);
    iso_json(iso_map_course($sel->fetch() ?: []), 201);
}

function iso_handle_courses_update(string $id): never
{
    $user = iso_require_admin();
    if (!iso_is_valid_id($id)) {
        iso_error('Invalid course ID.', 400);
    }

    $pdo = iso_db();
    $sel = $pdo->prepare('SELECT * FROM courses WHERE id = ? LIMIT 1');
    $sel->execute([$id]);
    $existing = $sel->fetch();
    if (!$existing) {
        iso_error('Course not found.', 404);
    }

    $body = iso_read_json_body();
    $nextStatus = in_array($body['status'] ?? '', ['draft', 'published', 'archived'], true)
        ? (string)$body['status']
        : (string)$existing['status'];
    $ts = iso_now_iso();
    $publishedAt = $nextStatus === 'published'
        ? (!empty($existing['publishedAt']) ? (string)$existing['publishedAt'] : $ts)
        : ($existing['publishedAt'] ?? null);

    $upd = $pdo->prepare(
        'UPDATE courses SET
            title = ?, slug = ?, shortDescription = ?, description = ?, categoryIds = ?, thumbnailUrl = ?,
            icon = ?, difficulty = ?, instructorName = ?, learningObjectives = ?, prerequisites = ?,
            estimatedDuration = ?, language = ?, displayOrder = ?, seoTitle = ?, seoDescription = ?,
            status = ?, publishedAt = ?, updatedAt = ?
         WHERE id = ?'
    );
    $upd->execute([
        array_key_exists('title', $body) ? iso_clean_string($body['title'], 160) : (string)$existing['title'],
        array_key_exists('slug', $body) ? iso_clean_string($body['slug'], 180) : (string)$existing['slug'],
        array_key_exists('shortDescription', $body) ? iso_clean_string($body['shortDescription'], 400) : (string)$existing['shortDescription'],
        array_key_exists('description', $body) ? iso_clean_string($body['description'], 8000) : (string)$existing['description'],
        array_key_exists('categoryIds', $body) ? json_encode(iso_clean_string_array($body['categoryIds'], 20, 128)) : (string)$existing['categoryIds'],
        array_key_exists('thumbnailUrl', $body) ? iso_clean_string($body['thumbnailUrl'], 1000) : (string)$existing['thumbnailUrl'],
        array_key_exists('icon', $body) ? iso_clean_string($body['icon'], 60) : (string)$existing['icon'],
        in_array($body['difficulty'] ?? '', ['Beginner', 'Intermediate', 'Advanced', 'Expert'], true)
            ? (string)$body['difficulty']
            : (string)$existing['difficulty'],
        array_key_exists('instructorName', $body) ? iso_clean_string($body['instructorName'], 120) : (string)$existing['instructorName'],
        array_key_exists('learningObjectives', $body) ? json_encode(iso_clean_string_array($body['learningObjectives'], 25, 300)) : (string)$existing['learningObjectives'],
        array_key_exists('prerequisites', $body) ? json_encode(iso_clean_string_array($body['prerequisites'], 25, 300)) : (string)$existing['prerequisites'],
        array_key_exists('estimatedDuration', $body) ? iso_clean_string($body['estimatedDuration'], 80) : (string)$existing['estimatedDuration'],
        array_key_exists('language', $body) ? iso_clean_string($body['language'], 60) : (string)$existing['language'],
        array_key_exists('displayOrder', $body) ? (int)$body['displayOrder'] : (int)$existing['displayOrder'],
        array_key_exists('seoTitle', $body) ? iso_clean_string($body['seoTitle'], 160) : (string)$existing['seoTitle'],
        array_key_exists('seoDescription', $body) ? iso_clean_string($body['seoDescription'], 320) : (string)$existing['seoDescription'],
        $nextStatus,
        $publishedAt,
        $ts,
        $id,
    ]);

    iso_audit_log($user['uid'], $user['email'], 'COURSE_UPDATED', 'course', $id, 'Updated course');
    $sel->execute([$id]);
    iso_json(iso_map_course($sel->fetch() ?: []));
}

function iso_handle_courses_delete(string $id): never
{
    $user = iso_require_admin();
    if (!iso_is_valid_id($id)) {
        iso_error('Invalid course ID.', 400);
    }
    $del = iso_db()->prepare('DELETE FROM courses WHERE id = ?');
    $del->execute([$id]);
    iso_audit_log($user['uid'], $user['email'], 'COURSE_DELETED', 'course', $id, 'Deleted course');
    iso_json(['deleted' => true, 'id' => $id]);
}
