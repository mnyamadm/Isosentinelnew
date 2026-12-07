<?php
declare(strict_types=1);

function iso_uploads_root(): string
{
    return dirname(__DIR__, 2) . '/uploads';
}

function iso_resolve_safe_upload_path(string $relativePath): ?string
{
    $root = iso_uploads_root();
    if (!is_dir($root)) {
        @mkdir($root, 0755, true);
    }
    $cleanRel = ltrim(str_replace('\\', '/', $relativePath), '/');
    if ($cleanRel === '' || str_contains($cleanRel, '..') || str_contains($cleanRel, "\0")) {
        return null;
    }
    return $root . '/' . $cleanRel;
}

function iso_handle_media_list(): never
{
    iso_require_admin();
    $rows = iso_db()->query('SELECT * FROM media ORDER BY createdAt DESC')->fetchAll();
    iso_json(array_map('iso_map_media', $rows));
}

function iso_handle_media_external_register(): never
{
    $user = iso_require_admin();
    $body = iso_read_json_body();

    $url = iso_clean_string($body['url'] ?? $body['downloadURL'] ?? '', 1500);
    if ($url === '' || !iso_is_safe_http_url($url)) {
        iso_error('Please enter a valid HTTP or HTTPS media URL.', 400);
    }

    $title = iso_clean_string($body['originalName'] ?? $body['title'] ?? '', 180);
    if ($title === '') {
        $pathPart = (string)(parse_url($url, PHP_URL_PATH) ?? '');
        $title = basename($pathPart) ?: 'External Asset';
    }

    $kind = iso_clean_string($body['kind'] ?? '', 30);
    $folderInput = iso_clean_string($body['folder'] ?? '', 40);
    $mime = iso_clean_string($body['mimeType'] ?? '', 120);

    if ($mime === '') {
        $lowerUrl = strtolower($url);
        if ($kind === 'image' || preg_match('/\.(png|jpe?g|webp|gif)(\?|$)/', $lowerUrl) === 1) {
            $mime = 'image/jpeg';
        } elseif ($kind === 'video' || str_contains($lowerUrl, 'youtube.com') || str_contains($lowerUrl, 'youtu.be') || str_contains($lowerUrl, 'vimeo.com') || preg_match('/\.(mp4|webm|mov|ogg)(\?|$)/', $lowerUrl) === 1) {
            $mime = 'video/mp4';
        } elseif (preg_match('/\.pdf(\?|$)/', $lowerUrl) === 1) {
            $mime = 'application/pdf';
        } else {
            $mime = $kind === 'document' ? 'application/pdf' : 'application/octet-stream';
        }
    }

    $folder = match (true) {
        in_array($folderInput, ['cms-media', 'lesson-docs', 'course-assets', 'videos'], true) => $folderInput,
        str_starts_with($mime, 'video/') => 'videos',
        str_starts_with($mime, 'image/') => 'cms-media',
        default => 'lesson-docs',
    };

    $id = iso_gen_id('med');
    $safeName = substr(preg_replace('/[^a-zA-Z0-9._-]/', '_', $title) ?: 'external_link', 0, 120);
    $provider = iso_detect_external_provider($url);
    $ts = iso_now_iso();

    $pdo = iso_db();
    $ins = $pdo->prepare(
        "INSERT INTO media (id, fileName, originalName, storagePath, downloadURL, mimeType, size, folder, sourceType, externalProvider, uploadedBy, createdAt)
         VALUES (?, ?, ?, '', ?, ?, 0, ?, 'external', ?, ?, ?)"
    );
    $ins->execute([$id, $safeName, $title, $url, $mime, $folder, $provider, $user['uid'], $ts]);

    iso_audit_log($user['uid'], $user['email'], 'MEDIA_EXTERNAL_ADDED', 'media', $id, "Registered external {$folder} URL ({$provider})");
    $sel = $pdo->prepare('SELECT * FROM media WHERE id = ? LIMIT 1');
    $sel->execute([$id]);
    iso_json(iso_map_media($sel->fetch() ?: []), 201);
}

function iso_handle_media_upload(): never
{
    $user = iso_require_admin();

    if (empty($_FILES['file']) || !is_array($_FILES['file'])) {
        iso_error('No file uploaded.', 400);
    }

    $file = $_FILES['file'];
    if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        iso_error('File upload failed or exceeded PHP upload_max_filesize limit. On InfinityFree, upload small images (<= 2 MB) or use Add External URL for documents and videos.', 400);
    }

    $origName = (string)($file['name'] ?? 'file');
    $tmpPath = (string)($file['tmp_name'] ?? '');
    $size = (int)($file['size'] ?? 0);
    $ext = strtolower(strrchr($origName, '.') ?: '');

    $blockedExt = ['.svg', '.html', '.htm', '.xhtml', '.js', '.mjs', '.cjs', '.php', '.phtml', '.phar', '.sh', '.bat', '.cmd', '.exe', '.dll', '.ps1'];
    if (in_array($ext, $blockedExt, true)) {
        iso_error("File extension \"{$ext}\" is blocked for security reasons.", 400);
    }

    $imageExt = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];
    $docExt = ['.pdf', '.docx', '.pptx', '.xlsx', '.doc', '.txt', '.md', '.csv', '.zip'];
    $videoExt = ['.mp4', '.webm', '.mov', '.ogg', '.m4v', '.3gp', '.mkv'];

    $requestedFolder = iso_clean_string($_POST['folder'] ?? 'auto', 40);
    $isImage = in_array($ext, $imageExt, true);
    $isVideo = in_array($ext, $videoExt, true);
    $isDoc = in_array($ext, $docExt, true);

    if ($isVideo && !iso_config('ALLOW_LOCAL_VIDEO_UPLOADS', false)) {
        iso_error(
            'Direct video uploads are disabled for InfinityFree hosting compliance. Host tutorial videos on YouTube/Vimeo or CDN and attach via Add External URL.',
            400
        );
    }

    if ($isDoc && !iso_config('ALLOW_LOCAL_DOC_UPLOADS', false)) {
        iso_error(
            'Large document storage on shared PHP hosting is disabled to stay within InfinityFree limits. Host PDFs/DOCX on Google Drive, Dropbox, OneDrive, or CDN and register the link via Add External URL.',
            400
        );
    }

    if (!$isImage) {
        iso_error('Only PNG, JPG, JPEG, WEBP, or GIF image uploads are permitted locally. Use Add External URL for documents and videos.', 400);
    }

    if (!iso_config('ALLOW_LOCAL_IMAGE_UPLOADS', true)) {
        iso_error('Local image uploads are disabled by server configuration. Use Add External URL instead.', 400);
    }

    $maxBytes = (int)iso_config('MAX_IMAGE_UPLOAD_BYTES', 2 * 1024 * 1024);
    if ($size <= 0 || $size > $maxBytes) {
        $mb = round($maxBytes / (1024 * 1024), 1);
        iso_error("Image exceeds the {$mb} MB shared-hosting upload limit. Compress the image or use Add External URL.", 400);
    }

    if (!is_uploaded_file($tmpPath) || !iso_verify_image_signature($tmpPath, $ext)) {
        iso_error('Uploaded image signature does not match its declared file type.', 400);
    }

    $folder = in_array($requestedFolder, ['cms-media', 'course-assets'], true) ? $requestedFolder : 'cms-media';
    $canonicalMime = match ($ext) {
        '.png' => 'image/png',
        '.jpg', '.jpeg' => 'image/jpeg',
        '.webp' => 'image/webp',
        '.gif' => 'image/gif',
        default => 'image/jpeg',
    };

    $id = iso_gen_id('med');
    $safeName = substr(preg_replace('/[^a-zA-Z0-9._-]/', '_', basename($origName)) ?: 'image.png', 0, 120);
    $relativePath = $folder . '/' . $id . '_' . $safeName;
    $targetPath = iso_resolve_safe_upload_path($relativePath);
    if ($targetPath === null) {
        iso_error('Invalid target storage path.', 400);
    }

    $dir = dirname($targetPath);
    if (!is_dir($dir)) {
        @mkdir($dir, 0755, true);
    }
    if (!move_uploaded_file($tmpPath, $targetPath)) {
        iso_error('Unable to write uploaded image to /uploads/. Check folder permissions.', 500);
    }

    $downloadURL = '/uploads/' . $relativePath;
    $ts = iso_now_iso();

    $pdo = iso_db();
    $ins = $pdo->prepare(
        "INSERT INTO media (id, fileName, originalName, storagePath, downloadURL, mimeType, size, folder, sourceType, externalProvider, uploadedBy, createdAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'upload', '', ?, ?)"
    );
    $ins->execute([$id, $safeName, $origName, $relativePath, $downloadURL, $canonicalMime, $size, $folder, $user['uid'], $ts]);

    iso_audit_log($user['uid'], $user['email'], 'MEDIA_UPLOADED', 'media', $id, "Uploaded \"{$safeName}\" to {$folder}");
    $sel = $pdo->prepare('SELECT * FROM media WHERE id = ? LIMIT 1');
    $sel->execute([$id]);
    iso_json(iso_map_media($sel->fetch() ?: []), 201);
}

function iso_handle_media_rename(string $id): never
{
    $user = iso_require_admin();
    if (!iso_is_valid_id($id)) {
        iso_error('Invalid media ID.', 400);
    }

    $pdo = iso_db();
    $sel = $pdo->prepare('SELECT * FROM media WHERE id = ? LIMIT 1');
    $sel->execute([$id]);
    if (!$sel->fetch()) {
        iso_error('Media item not found.', 404);
    }

    $body = iso_read_json_body();
    $nextName = iso_clean_string($body['originalName'] ?? '', 160);
    if ($nextName === '') {
        iso_error('New display file name is required.', 400);
    }

    $upd = $pdo->prepare('UPDATE media SET originalName = ? WHERE id = ?');
    $upd->execute([$nextName, $id]);

    iso_audit_log($user['uid'], $user['email'], 'MEDIA_RENAMED', 'media', $id, "Renamed media asset to \"{$nextName}\"");
    $sel->execute([$id]);
    iso_json(iso_map_media($sel->fetch() ?: []));
}

function iso_handle_media_replace(string $id): never
{
    $user = iso_require_admin();
    if (!iso_is_valid_id($id)) {
        iso_error('Invalid media ID.', 400);
    }

    $pdo = iso_db();
    $sel = $pdo->prepare('SELECT * FROM media WHERE id = ? LIMIT 1');
    $sel->execute([$id]);
    $existing = $sel->fetch();
    if (!$existing) {
        iso_error('Media item not found.', 404);
    }

    if (empty($_FILES['file']) || !is_array($_FILES['file']) || ($_FILES['file']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        iso_error('Replacement image file is required.', 400);
    }

    if (!iso_config('ALLOW_LOCAL_IMAGE_UPLOADS', true)) {
        iso_error('Local uploads are disabled in configuration.', 400);
    }

    $file = $_FILES['file'];
    $origName = (string)($file['name'] ?? 'image.png');
    $tmpPath = (string)($file['tmp_name'] ?? '');
    $size = (int)($file['size'] ?? 0);
    $ext = strtolower(strrchr($origName, '.') ?: '');
    $maxBytes = (int)iso_config('MAX_IMAGE_UPLOAD_BYTES', 2 * 1024 * 1024);

    if (!in_array($ext, ['.png', '.jpg', '.jpeg', '.webp', '.gif'], true)) {
        iso_error('Only PNG, JPG, JPEG, WEBP, or GIF images can be replaced locally.', 400);
    }
    if ($size <= 0 || $size > $maxBytes) {
        iso_error('Replacement image exceeds size limit.', 400);
    }
    if (!is_uploaded_file($tmpPath) || !iso_verify_image_signature($tmpPath, $ext)) {
        iso_error('Uploaded file signature does not match an allowed image.', 400);
    }

    $folder = in_array($existing['folder'] ?? '', ['cms-media', 'course-assets'], true) ? (string)$existing['folder'] : 'cms-media';
    $canonicalMime = match ($ext) {
        '.png' => 'image/png',
        '.jpg', '.jpeg' => 'image/jpeg',
        '.webp' => 'image/webp',
        '.gif' => 'image/gif',
        default => 'image/jpeg',
    };

    $safeName = substr(preg_replace('/[^a-zA-Z0-9._-]/', '_', basename($origName)) ?: 'image.png', 0, 120);
    $relativePath = $folder . '/' . $id . '_' . $safeName;
    $targetPath = iso_resolve_safe_upload_path($relativePath);
    if ($targetPath === null) {
        iso_error('Invalid target storage path.', 400);
    }

    $oldPath = !empty($existing['storagePath']) ? iso_resolve_safe_upload_path((string)$existing['storagePath']) : null;
    if ($oldPath !== null && $oldPath !== $targetPath && is_file($oldPath)) {
        @unlink($oldPath);
    }

    if (!is_dir(dirname($targetPath))) {
        @mkdir(dirname($targetPath), 0755, true);
    }
    if (!move_uploaded_file($tmpPath, $targetPath)) {
        iso_error('Unable to write replacement image.', 500);
    }

    $downloadURL = '/uploads/' . $relativePath;
    $upd = $pdo->prepare(
        "UPDATE media SET fileName = ?, originalName = ?, storagePath = ?, downloadURL = ?, mimeType = ?, size = ?, sourceType = 'upload' WHERE id = ?"
    );
    $upd->execute([$safeName, $origName, $relativePath, $downloadURL, $canonicalMime, $size, $id]);

    iso_audit_log($user['uid'], $user['email'], 'MEDIA_REPLACED', 'media', $id, "Replaced media file with \"{$safeName}\"");
    $sel->execute([$id]);
    iso_json(iso_map_media($sel->fetch() ?: []));
}

function iso_handle_media_delete(string $id): never
{
    $user = iso_require_admin();
    if (!iso_is_valid_id($id)) {
        iso_error('Invalid media ID.', 400);
    }

    $pdo = iso_db();
    $sel = $pdo->prepare('SELECT * FROM media WHERE id = ? LIMIT 1');
    $sel->execute([$id]);
    $item = $sel->fetch();
    if (!$item) {
        iso_error('Media item not found.', 404);
    }

    if (!empty($item['storagePath'])) {
        $resolved = iso_resolve_safe_upload_path((string)$item['storagePath']);
        if ($resolved !== null && is_file($resolved)) {
            @unlink($resolved);
        }
    }

    $del = $pdo->prepare('DELETE FROM media WHERE id = ?');
    $del->execute([$id]);
    iso_audit_log($user['uid'], $user['email'], 'MEDIA_DELETED', 'media', $id, 'Deleted media record');
    iso_json(['deleted' => true, 'id' => $id]);
}
