<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';
iso_bootstrap();

require_once __DIR__ . '/routes/helpers.php';
require_once __DIR__ . '/routes/auth.php';
require_once __DIR__ . '/routes/bootstrap_admin.php';
require_once __DIR__ . '/routes/categories.php';
require_once __DIR__ . '/routes/courses.php';
require_once __DIR__ . '/routes/lessons.php';
require_once __DIR__ . '/routes/subtopics.php';
require_once __DIR__ . '/routes/versions.php';
require_once __DIR__ . '/routes/videos.php';
require_once __DIR__ . '/routes/media.php';
require_once __DIR__ . '/routes/assessments.php';
require_once __DIR__ . '/routes/students.php';
require_once __DIR__ . '/routes/certificates.php';
require_once __DIR__ . '/routes/operations.php';

$method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
$rawUri = (string)($_SERVER['REQUEST_URI'] ?? '/api/health');
$pathOnly = (string)(parse_url($rawUri, PHP_URL_PATH) ?? '/');

// Strip optional base subdirectory and '/api' prefix cleanly
if (preg_match('#^.*/api(?=/|$)(.*)$#', $pathOnly, $m) === 1) {
    $route = '/' . ltrim($m[1], '/');
} else {
    $route = '/' . ltrim($pathOnly, '/');
}
$route = $route === '/' ? '/' : rtrim($route, '/');

// Support OPTIONS cleanly for same-origin preflight if triggered
if ($method === 'OPTIONS') {
    http_response_code(204);
    exit;
}

// ==================== ROUTING TABLE ====================

if ($route === '/health' && $method === 'GET') {
    iso_handle_health();
}
if ($route === '/csrf' && $method === 'GET') {
    iso_handle_csrf();
}

// Auth & Admin Bootstrap
if (($route === '/auth/login' || $route === '/admin/login') && $method === 'POST') {
    iso_handle_admin_login();
}
if ($route === '/auth/logout' && $method === 'POST') {
    iso_handle_logout();
}
if ($route === '/auth/session' && $method === 'GET') {
    iso_handle_session();
}
if ($route === '/auth/change-password' && $method === 'POST') {
    iso_handle_change_password();
}
if ($route === '/admin/bootstrap/status' && $method === 'GET') {
    iso_handle_bootstrap_status();
}
if ($route === '/admin/bootstrap' && $method === 'POST') {
    iso_handle_bootstrap_admin();
}

// Categories
if ($route === '/categories' && $method === 'GET') {
    iso_handle_categories_list();
}
if ($route === '/categories' && $method === 'POST') {
    iso_handle_categories_create();
}
if (preg_match('#^/categories/([^/]+)$#', $route, $m) === 1) {
    $id = rawurldecode($m[1]);
    if ($method === 'PATCH') {
        iso_handle_categories_update($id);
    }
    if ($method === 'DELETE') {
        iso_handle_categories_delete($id);
    }
}

// Courses
if ($route === '/courses' && $method === 'GET') {
    iso_handle_courses_list();
}
if ($route === '/courses' && $method === 'POST') {
    iso_handle_courses_create();
}
if (preg_match('#^/courses/([^/]+)$#', $route, $m) === 1) {
    $id = rawurldecode($m[1]);
    if ($method === 'PATCH') {
        iso_handle_courses_update($id);
    }
    if ($method === 'DELETE') {
        iso_handle_courses_delete($id);
    }
}

// Topics Search & Lessons
if ($route === '/topics/search' && $method === 'GET') {
    iso_handle_topics_search();
}
if ($route === '/lessons' && $method === 'GET') {
    iso_handle_lessons_list();
}
if ($route === '/lessons' && $method === 'POST') {
    iso_handle_lessons_create();
}
if (preg_match('#^/lessons/([^/]+)/duplicate$#', $route, $m) === 1 && $method === 'POST') {
    iso_handle_lessons_duplicate(rawurldecode($m[1]));
}
if (preg_match('#^/lessons/([^/]+)/subtopics/reorder$#', $route, $m) === 1 && $method === 'POST') {
    iso_handle_subtopics_reorder(rawurldecode($m[1]));
}
if (preg_match('#^/lessons/([^/]+)/subtopics$#', $route, $m) === 1) {
    $lessonId = rawurldecode($m[1]);
    if ($method === 'GET') {
        iso_handle_subtopics_list($lessonId);
    }
    if ($method === 'POST') {
        iso_handle_subtopics_create($lessonId);
    }
}
if (preg_match('#^/lessons/([^/]+)$#', $route, $m) === 1) {
    $id = rawurldecode($m[1]);
    if ($method === 'GET') {
        iso_handle_lessons_get($id);
    }
    if ($method === 'PATCH') {
        iso_handle_lessons_update($id);
    }
    if ($method === 'DELETE') {
        iso_handle_lessons_delete($id);
    }
}

// Subtopics
if (preg_match('#^/subtopics/([^/]+)/move$#', $route, $m) === 1 && $method === 'POST') {
    iso_handle_subtopics_move(rawurldecode($m[1]));
}
if (preg_match('#^/subtopics/([^/]+)/duplicate$#', $route, $m) === 1 && $method === 'POST') {
    iso_handle_subtopics_duplicate(rawurldecode($m[1]));
}
if (preg_match('#^/subtopics/([^/]+)$#', $route, $m) === 1) {
    $id = rawurldecode($m[1]);
    if ($method === 'PATCH') {
        iso_handle_subtopics_update($id);
    }
    if ($method === 'DELETE') {
        iso_handle_subtopics_delete($id);
    }
}

// Content Versions
if (preg_match('#^/versions/([^/]+)/([^/]+)$#', $route, $m) === 1 && $method === 'GET') {
    iso_handle_versions_list(rawurldecode($m[1]), rawurldecode($m[2]));
}
if (preg_match('#^/versions/([^/]+)/restore$#', $route, $m) === 1 && $method === 'POST') {
    iso_handle_versions_restore(rawurldecode($m[1]));
}

// Videos
if ($route === '/videos' && $method === 'GET') {
    iso_handle_videos_list();
}
if ($route === '/videos' && $method === 'POST') {
    iso_handle_videos_create();
}
if (preg_match('#^/videos/([^/]+)$#', $route, $m) === 1) {
    $id = rawurldecode($m[1]);
    if ($method === 'PATCH') {
        iso_handle_videos_update($id);
    }
    if ($method === 'DELETE') {
        iso_handle_videos_delete($id);
    }
}

// Media (External URL registration + Optional small image upload)
if ($route === '/media' && $method === 'GET') {
    iso_handle_media_list();
}
if ($route === '/media/external' && $method === 'POST') {
    iso_handle_media_external_register();
}
if ($route === '/media/upload' && $method === 'POST') {
    iso_handle_media_upload();
}
if (preg_match('#^/media/([^/]+)/replace$#', $route, $m) === 1 && $method === 'POST') {
    iso_handle_media_replace(rawurldecode($m[1]));
}
if (preg_match('#^/media/([^/]+)$#', $route, $m) === 1) {
    $id = rawurldecode($m[1]);
    if ($method === 'PATCH') {
        iso_handle_media_rename($id);
    }
    if ($method === 'DELETE') {
        iso_handle_media_delete($id);
    }
}

// Assessments
if ($route === '/assessments' && $method === 'GET') {
    iso_handle_assessments_list();
}
if ($route === '/assessments' && $method === 'POST') {
    iso_handle_assessments_save();
}
if (preg_match('#^/assessments/([^/]+)/submit$#', $route, $m) === 1 && $method === 'POST') {
    iso_handle_assessments_submit(rawurldecode($m[1]));
}
if (preg_match('#^/assessments/([^/]+)$#', $route, $m) === 1) {
    $id = rawurldecode($m[1]);
    if ($method === 'GET') {
        iso_handle_assessments_get($id);
    }
    if ($method === 'DELETE') {
        iso_handle_assessments_delete($id);
    }
}

// Students, Progress & Attempts
if ($route === '/students' && $method === 'GET') {
    iso_handle_students_list();
}
if (preg_match('#^/students/([^/]+)$#', $route, $m) === 1 && $method === 'PATCH') {
    iso_handle_students_update(rawurldecode($m[1]));
}
if ($route === '/progress' && $method === 'GET') {
    iso_handle_progress_list();
}
if ($route === '/attempts' && $method === 'GET') {
    iso_handle_attempts_list();
}

// Certificates
if ($route === '/certificates' && $method === 'GET') {
    iso_handle_certificates_list();
}
if (preg_match('#^/certificates/verify/([^/]+)$#', $route, $m) === 1 && $method === 'GET') {
    iso_handle_certificates_verify(rawurldecode($m[1]));
}
if (preg_match('#^/certificates/([^/]+)$#', $route, $m) === 1 && $method === 'PATCH') {
    iso_handle_certificates_update(rawurldecode($m[1]));
}

// Contact Messages
if ($route === '/contact' && $method === 'GET') {
    iso_handle_contact_list();
}
if ($route === '/contact' && $method === 'POST') {
    iso_handle_contact_create();
}
if (preg_match('#^/contact/([^/]+)$#', $route, $m) === 1) {
    $id = rawurldecode($m[1]);
    if ($method === 'PATCH') {
        iso_handle_contact_update($id);
    }
    if ($method === 'DELETE') {
        iso_handle_contact_delete($id);
    }
}

// Notifications, Logs, Settings, Admins, Backups
if ($route === '/notifications' && $method === 'GET') {
    iso_handle_notifications_list();
}
if ($route === '/notifications' && $method === 'POST') {
    iso_handle_notifications_create();
}
if (preg_match('#^/notifications/([^/]+)/read$#', $route, $m) === 1 && $method === 'PATCH') {
    iso_handle_notifications_mark_read(rawurldecode($m[1]));
}
if ($route === '/logs' && $method === 'GET') {
    iso_handle_logs_list();
}
if ($route === '/settings/public' && $method === 'GET') {
    iso_handle_settings_public_get();
}
if ($route === '/settings/public' && $method === 'PUT') {
    iso_handle_settings_public_put();
}
if ($route === '/admins' && $method === 'GET') {
    iso_handle_admins_list();
}
if ($route === '/admins' && $method === 'POST') {
    iso_handle_admins_save();
}
if (preg_match('#^/admins/([^/]+)$#', $route, $m) === 1 && $method === 'DELETE') {
    iso_handle_admins_delete(rawurldecode($m[1]));
}
if ($route === '/admin/backups/export' && $method === 'GET') {
    iso_handle_backups_export();
}
if ($route === '/admin/backups' && $method === 'GET') {
    iso_handle_backups_list();
}
if ($route === '/admin/backups' && $method === 'POST') {
    iso_handle_backups_create_metadata();
}

iso_error('API endpoint not found.', 404);
