<?php
declare(strict_types=1);

function iso_handle_videos_list(): never
{
    $user = iso_optional_auth();
    $pdo = iso_db();
    if ($user !== null && (($_GET['scope'] ?? '') === 'all')) {
        $rows = $pdo->query('SELECT * FROM videos ORDER BY displayOrder ASC, createdAt DESC')->fetchAll();
    } else {
        $rows = $pdo->query("SELECT * FROM videos WHERE status = 'published' ORDER BY displayOrder ASC, createdAt DESC")->fetchAll();
    }
    iso_json(array_map('iso_map_video', $rows));
}

function iso_handle_videos_create(): never
{
    $user = iso_require_admin();
    $body = iso_read_json_body();
    $title = iso_clean_string($body['title'] ?? '', 200);
    $videoUrl = iso_clean_string($body['videoUrl'] ?? '', 1500);
    if ($title === '' || $videoUrl === '' || !iso_is_safe_http_url($videoUrl)) {
        iso_error('Valid video title and HTTP/HTTPS/uploaded videoUrl are required.', 400);
    }

    $id = iso_is_valid_id($body['id'] ?? null) ? (string)$body['id'] : iso_gen_id('vid');
    $status = ($body['status'] ?? '') === 'published' ? 'published' : 'draft';
    $ts = iso_now_iso();

    $pdo = iso_db();
    $ins = $pdo->prepare(
        'INSERT INTO videos (id, title, description, courseId, categoryId, videoUrl, storagePath, thumbnailUrl, duration, tags, displayOrder, status, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    $ins->execute([
        $id,
        $title,
        iso_clean_string($body['description'] ?? '', 2000),
        iso_clean_string($body['courseId'] ?? '', 128),
        iso_clean_string($body['categoryId'] ?? '', 128),
        $videoUrl,
        iso_clean_string($body['storagePath'] ?? '', 500),
        iso_clean_string($body['thumbnailUrl'] ?? '', 1500),
        iso_clean_string($body['duration'] ?? '', 40) ?: '10:00',
        json_encode(iso_clean_string_array($body['tags'] ?? [], 15, 60)),
        (int)($body['displayOrder'] ?? 0),
        $status,
        $ts,
        $ts,
    ]);

    iso_audit_log($user['uid'], $user['email'], 'VIDEO_CREATED', 'video', $id, "Created video \"{$title}\"");
    $sel = $pdo->prepare('SELECT * FROM videos WHERE id = ? LIMIT 1');
    $sel->execute([$id]);
    iso_json(iso_map_video($sel->fetch() ?: []), 201);
}

function iso_handle_videos_update(string $id): never
{
    $user = iso_require_admin();
    if (!iso_is_valid_id($id)) {
        iso_error('Invalid video ID.', 400);
    }

    $pdo = iso_db();
    $sel = $pdo->prepare('SELECT * FROM videos WHERE id = ? LIMIT 1');
    $sel->execute([$id]);
    $existing = $sel->fetch();
    if (!$existing) {
        iso_error('Video not found.', 404);
    }

    $body = iso_read_json_body();
    $nextVideoUrl = (string)$existing['videoUrl'];
    if (array_key_exists('videoUrl', $body)) {
        $candidate = iso_clean_string($body['videoUrl'], 1500);
        if (!iso_is_safe_http_url($candidate)) {
            iso_error('Invalid videoUrl.', 400);
        }
        $nextVideoUrl = $candidate;
    }

    $upd = $pdo->prepare(
        'UPDATE videos SET
            title = ?, description = ?, courseId = ?, categoryId = ?, videoUrl = ?, storagePath = ?,
            thumbnailUrl = ?, duration = ?, tags = ?, displayOrder = ?, status = ?, updatedAt = ?
         WHERE id = ?'
    );
    $upd->execute([
        array_key_exists('title', $body) ? iso_clean_string($body['title'], 200) : (string)$existing['title'],
        array_key_exists('description', $body) ? iso_clean_string($body['description'], 2000) : (string)$existing['description'],
        array_key_exists('courseId', $body) ? iso_clean_string($body['courseId'], 128) : (string)$existing['courseId'],
        array_key_exists('categoryId', $body) ? iso_clean_string($body['categoryId'], 128) : (string)$existing['categoryId'],
        $nextVideoUrl,
        array_key_exists('storagePath', $body) ? iso_clean_string($body['storagePath'], 500) : (string)$existing['storagePath'],
        array_key_exists('thumbnailUrl', $body) ? iso_clean_string($body['thumbnailUrl'], 1500) : (string)$existing['thumbnailUrl'],
        array_key_exists('duration', $body) ? iso_clean_string($body['duration'], 40) : (string)$existing['duration'],
        array_key_exists('tags', $body) ? json_encode(iso_clean_string_array($body['tags'], 15, 60)) : (string)$existing['tags'],
        array_key_exists('displayOrder', $body) ? (int)$body['displayOrder'] : (int)$existing['displayOrder'],
        in_array($body['status'] ?? '', ['draft', 'published'], true) ? (string)$body['status'] : (string)$existing['status'],
        iso_now_iso(),
        $id,
    ]);

    iso_audit_log($user['uid'], $user['email'], 'VIDEO_UPDATED', 'video', $id, 'Updated video');
    $sel->execute([$id]);
    iso_json(iso_map_video($sel->fetch() ?: []));
}

function iso_handle_videos_delete(string $id): never
{
    $user = iso_require_admin();
    if (!iso_is_valid_id($id)) {
        iso_error('Invalid video ID.', 400);
    }
    $del = iso_db()->prepare('DELETE FROM videos WHERE id = ?');
    $del->execute([$id]);
    iso_audit_log($user['uid'], $user['email'], 'VIDEO_DELETED', 'video', $id, 'Deleted video');
    iso_json(['deleted' => true, 'id' => $id]);
}
