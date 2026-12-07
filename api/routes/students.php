<?php
declare(strict_types=1);

function iso_handle_students_list(): never
{
    iso_require_admin();
    $rows = iso_db()->query('SELECT * FROM users ORDER BY createdAt DESC')->fetchAll();
    iso_json(array_map('iso_map_user_profile', $rows));
}

function iso_handle_students_update(string $id): never
{
    $user = iso_require_admin();
    if (!iso_is_valid_id($id)) {
        iso_error('Invalid student ID.', 400);
    }

    $pdo = iso_db();
    $sel = $pdo->prepare('SELECT * FROM users WHERE uid = ? LIMIT 1');
    $sel->execute([$id]);
    $existing = $sel->fetch();
    if (!$existing) {
        iso_error('User not found.', 404);
    }

    $body = iso_read_json_body();
    $accountStatus = in_array($body['accountStatus'] ?? '', ['active', 'suspended'], true)
        ? (string)$body['accountStatus']
        : (string)$existing['accountStatus'];
    $adminNotes = array_key_exists('adminNotes', $body)
        ? iso_clean_string($body['adminNotes'], 1000)
        : (string)($existing['adminNotes'] ?? '');

    $upd = $pdo->prepare('UPDATE users SET accountStatus = ?, adminNotes = ?, updatedAt = ? WHERE uid = ?');
    $upd->execute([$accountStatus, $adminNotes, iso_now_iso(), $id]);

    iso_audit_log($user['uid'], $user['email'], 'STUDENT_UPDATED', 'user', $id, "Account status set to {$accountStatus}");
    $sel->execute([$id]);
    iso_json(iso_map_user_profile($sel->fetch() ?: []));
}

function iso_handle_progress_list(): never
{
    iso_require_admin();
    $pdo = iso_db();

    $validLessonIds = [];
    foreach ($pdo->query('SELECT id FROM lessons')->fetchAll() as $l) {
        $validLessonIds[(string)$l['id']] = true;
    }
    $validAssessmentIds = [];
    foreach ($pdo->query('SELECT id FROM assessments')->fetchAll() as $a) {
        $validAssessmentIds[(string)$a['id']] = true;
    }

    $pdo->beginTransaction();
    try {
        $rows = $pdo->query('SELECT * FROM student_progress ORDER BY updatedAt DESC')->fetchAll();
        $upd = $pdo->prepare('UPDATE student_progress SET completedLessonIds = ?, passedAssessmentIds = ?, updatedAt = ? WHERE id = ?');
        $ts = iso_now_iso();
        $out = [];

        foreach ($rows as $r) {
            $id = (string)$r['id'];
            $rawCompleted = iso_json_decode_array($r['completedLessonIds'] ?? '[]', []);
            $rawPassed = iso_json_decode_array($r['passedAssessmentIds'] ?? '[]', []);

            $completedLessonIds = array_values(array_unique(array_filter(
                $rawCompleted,
                static fn(mixed $lid): bool => is_string($lid) && isset($validLessonIds[$lid])
            )));
            $passedAssessmentIds = array_values(array_unique(array_filter(
                $rawPassed,
                static fn(mixed $qid): bool => is_string($qid) && (isset($validAssessmentIds[$qid]) || isset($validLessonIds[$qid]))
            )));

            $updatedAt = (string)($r['updatedAt'] ?? '');
            if (count($completedLessonIds) !== count($rawCompleted) || count($passedAssessmentIds) !== count($rawPassed)) {
                $updatedAt = $ts;
                $upd->execute([json_encode($completedLessonIds), json_encode($passedAssessmentIds), $ts, $id]);
            }

            $out[] = [
                'id' => $id,
                'studentId' => (string)$r['studentId'],
                'courseId' => (string)($r['courseId'] ?? ''),
                'completedLessonIds' => $completedLessonIds,
                'passedAssessmentIds' => $passedAssessmentIds,
                'lastAccessedAt' => (string)($r['lastAccessedAt'] ?? ''),
                'updatedAt' => $updatedAt,
            ];
        }

        $pdo->commit();
        iso_json($out);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}

function iso_handle_attempts_list(): never
{
    iso_require_admin();
    $rows = iso_db()->query('SELECT * FROM assessment_attempts ORDER BY submittedAt DESC')->fetchAll();
    $mapped = array_map(static function (array $r): array {
        $ans = iso_json_decode_array($r['submittedAnswers'] ?? '{}', []);
        return [
            'id' => (string)$r['id'],
            'studentId' => (string)$r['studentId'],
            'assessmentId' => (string)$r['assessmentId'],
            'assessmentTitle' => (string)($r['assessmentTitle'] ?? ''),
            'submittedAnswers' => $ans === [] ? new stdClass() : $ans,
            'score' => (int)($r['score'] ?? 0),
            'percentage' => (int)($r['percentage'] ?? 0),
            'passed' => (bool)($r['passed'] ?? false),
            'attemptNumber' => (int)($r['attemptNumber'] ?? 1),
            'timeTaken' => (int)($r['timeTaken'] ?? 0),
            'submittedAt' => (string)($r['submittedAt'] ?? ''),
        ];
    }, $rows);

    iso_json($mapped);
}
