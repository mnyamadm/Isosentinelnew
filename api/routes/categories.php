<?php
declare(strict_types=1);

function iso_handle_categories_list(): never
{
    $user = iso_optional_auth();
    $pdo = iso_db();
    $scope = (string)($_GET['scope'] ?? '');

    if ($user !== null && $scope === 'all') {
        $rows = $pdo->query('SELECT * FROM categories ORDER BY displayOrder ASC, createdAt DESC')->fetchAll();
    } else {
        $rows = $pdo->query("SELECT * FROM categories WHERE status = 'active' ORDER BY displayOrder ASC, createdAt DESC")->fetchAll();
    }
    iso_json(array_map('iso_map_category', $rows));
}

function iso_handle_categories_create(): never
{
    $user = iso_require_admin();
    $body = iso_read_json_body();
    $name = iso_clean_string($body['name'] ?? '', 120);
    if ($name === '') {
        iso_error('Category name is required.', 400);
    }

    $id = iso_is_valid_id($body['id'] ?? null) ? (string)$body['id'] : iso_gen_id('cat');
    $slug = iso_clean_string($body['slug'] ?? '', 140) ?: iso_slugify($name);
    $ts = iso_now_iso();
    $status = ($body['status'] ?? '') === 'inactive' ? 'inactive' : 'active';

    $pdo = iso_db();
    $stmt = $pdo->prepare(
        'INSERT INTO categories (id, name, slug, description, icon, imageUrl, color, displayOrder, status, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    $stmt->execute([
        $id,
        $name,
        $slug,
        iso_clean_string($body['description'] ?? '', 1000),
        iso_clean_string($body['icon'] ?? '', 60) ?: 'Shield',
        iso_clean_string($body['imageUrl'] ?? '', 1000),
        iso_clean_string($body['color'] ?? '', 40) ?: 'cyber-cyan',
        (int)($body['displayOrder'] ?? 0),
        $status,
        $ts,
        $ts,
    ]);

    iso_audit_log($user['uid'], $user['email'], 'CATEGORY_CREATED', 'category', $id, "Created category \"{$name}\"");
    $sel = $pdo->prepare('SELECT * FROM categories WHERE id = ? LIMIT 1');
    $sel->execute([$id]);
    iso_json(iso_map_category($sel->fetch() ?: []), 201);
}

function iso_handle_categories_update(string $id): never
{
    $user = iso_require_admin();
    if (!iso_is_valid_id($id)) {
        iso_error('Invalid category ID.', 400);
    }

    $pdo = iso_db();
    $sel = $pdo->prepare('SELECT * FROM categories WHERE id = ? LIMIT 1');
    $sel->execute([$id]);
    $existing = $sel->fetch();
    if (!$existing) {
        iso_error('Category not found.', 404);
    }

    $body = iso_read_json_body();
    $name = array_key_exists('name', $body) ? iso_clean_string($body['name'], 120) : (string)$existing['name'];
    $slug = array_key_exists('slug', $body) ? iso_clean_string($body['slug'], 140) : (string)$existing['slug'];
    $description = array_key_exists('description', $body) ? iso_clean_string($body['description'], 1000) : (string)$existing['description'];
    $icon = array_key_exists('icon', $body) ? iso_clean_string($body['icon'], 60) : (string)$existing['icon'];
    $imageUrl = array_key_exists('imageUrl', $body) ? iso_clean_string($body['imageUrl'], 1000) : (string)$existing['imageUrl'];
    $color = array_key_exists('color', $body) ? iso_clean_string($body['color'], 40) : (string)$existing['color'];
    $displayOrder = array_key_exists('displayOrder', $body) ? (int)$body['displayOrder'] : (int)$existing['displayOrder'];
    $status = in_array($body['status'] ?? '', ['active', 'inactive'], true) ? (string)$body['status'] : (string)$existing['status'];

    $upd = $pdo->prepare(
        'UPDATE categories SET name = ?, slug = ?, description = ?, icon = ?, imageUrl = ?, color = ?, displayOrder = ?, status = ?, updatedAt = ? WHERE id = ?'
    );
    $upd->execute([$name, $slug, $description, $icon, $imageUrl, $color, $displayOrder, $status, iso_now_iso(), $id]);

    iso_audit_log($user['uid'], $user['email'], 'CATEGORY_UPDATED', 'category', $id, 'Updated category');
    $sel->execute([$id]);
    iso_json(iso_map_category($sel->fetch() ?: []));
}

function iso_handle_categories_delete(string $id): never
{
    $user = iso_require_admin();
    if (!iso_is_valid_id($id)) {
        iso_error('Invalid category ID.', 400);
    }

    $pdo = iso_db();
    $courses = $pdo->query("SELECT id, categoryIds, status FROM courses WHERE status != 'archived'")->fetchAll();
    $linkedActive = array_values(array_filter(
        $courses,
        static fn(array $c): bool => in_array($id, iso_json_decode_array($c['categoryIds'] ?? '[]', []), true)
    ));

    $body = iso_read_json_body();
    $reassignTo = iso_clean_string($_GET['reassignTo'] ?? $body['reassignTo'] ?? '', 128);
    if (count($linkedActive) > 0 && $reassignTo === '') {
        iso_error(
            'Category is assigned to ' . count($linkedActive) . ' course(s). Reassign them before deleting.',
            409,
            ['linkedCourseCount' => count($linkedActive)]
        );
    }

    if (count($linkedActive) > 0 && $reassignTo !== '' && iso_is_valid_id($reassignTo)) {
        $ts = iso_now_iso();
        $upd = $pdo->prepare('UPDATE courses SET categoryIds = ?, updatedAt = ? WHERE id = ?');
        foreach ($linkedActive as $c) {
            $cats = iso_json_decode_array($c['categoryIds'] ?? '[]', []);
            $nextCats = array_values(array_unique(array_merge(
                array_filter($cats, static fn(mixed $x): bool => $x !== $id),
                [$reassignTo]
            )));
            $upd->execute([json_encode($nextCats), $ts, $c['id']]);
        }
    }

    $del = $pdo->prepare('DELETE FROM categories WHERE id = ?');
    $del->execute([$id]);
    iso_audit_log($user['uid'], $user['email'], 'CATEGORY_DELETED', 'category', $id, 'Deleted category');
    iso_json(['deleted' => true, 'id' => $id]);
}
