<?php
declare(strict_types=1);

function iso_map_assessment_row(array $row): array
{
    $row['duration'] = (int)($row['duration'] ?? 20);
    $row['passingScore'] = (int)($row['passingScore'] ?? 70);
    $row['maximumAttempts'] = (int)($row['maximumAttempts'] ?? 5);
    return $row;
}

function iso_handle_assessments_list(): never
{
    $user = iso_optional_auth();
    $pdo = iso_db();
    if ($user !== null && (($_GET['scope'] ?? '') === 'all')) {
        $rows = $pdo->query('SELECT * FROM assessments ORDER BY createdAt DESC')->fetchAll();
    } else {
        $rows = $pdo->query("SELECT * FROM assessments WHERE status = 'published' ORDER BY createdAt DESC")->fetchAll();
    }
    iso_json(array_map('iso_map_assessment_row', $rows));
}

function iso_handle_assessments_get(string $id): never
{
    if (!iso_is_valid_id($id)) {
        iso_error('Invalid assessment ID.', 400);
    }

    $user = iso_optional_auth();
    $isAdmin = $user !== null;
    $pdo = iso_db();

    $aStmt = $pdo->prepare('SELECT * FROM assessments WHERE id = ? LIMIT 1');
    $aStmt->execute([$id]);
    $assessment = $aStmt->fetch();
    if (!$assessment || (($assessment['status'] ?? '') !== 'published' && !$isAdmin)) {
        iso_error('Assessment not found.', 404);
    }

    if ($isAdmin) {
        $qStmt = $pdo->prepare('SELECT * FROM assessment_questions WHERE assessmentId = ? ORDER BY sortOrder ASC');
        $qStmt->execute([$id]);
    } else {
        $qStmt = $pdo->prepare(
            "SELECT id, assessmentId, question, questionType, options, points, difficulty, sortOrder, status
             FROM assessment_questions WHERE assessmentId = ? AND status = 'published' ORDER BY sortOrder ASC"
        );
        $qStmt->execute([$id]);
    }

    $questions = [];
    foreach ($qStmt->fetchAll() as $q) {
        $item = [
            'id' => (string)$q['id'],
            'assessmentId' => (string)$q['assessmentId'],
            'question' => (string)$q['question'],
            'questionType' => (string)$q['questionType'],
            'options' => iso_json_decode_array($q['options'] ?? '[]', []),
            'points' => (int)($q['points'] ?? 1),
            'difficulty' => (string)($q['difficulty'] ?? 'Intermediate'),
            'order' => (int)($q['sortOrder'] ?? 0),
            'status' => (string)($q['status'] ?? 'published'),
        ];
        if ($isAdmin) {
            $item['correctAnswer'] = (string)($q['correctAnswer'] ?? '');
            $item['explanation'] = (string)($q['explanation'] ?? '');
        }
        $questions[] = $item;
    }

    iso_json([
        'assessment' => iso_map_assessment_row($assessment),
        'questions' => $questions,
    ]);
}

function iso_handle_assessments_save(): never
{
    $user = iso_require_admin();
    $body = iso_read_json_body();
    $title = iso_clean_string($body['title'] ?? '', 200);
    if ($title === '') {
        iso_error('Assessment title is required.', 400);
    }

    $id = iso_is_valid_id($body['id'] ?? null) ? (string)$body['id'] : iso_gen_id('asm');
    $status = ($body['status'] ?? '') === 'published' ? 'published' : 'draft';
    $difficulty = in_array($body['difficulty'] ?? '', ['Beginner', 'Intermediate', 'Advanced', 'Expert'], true)
        ? (string)$body['difficulty']
        : 'Intermediate';
    $duration = max(1, (int)($body['duration'] ?? 20));
    $passingScore = min(100, max(1, (int)($body['passingScore'] ?? 70)));
    $maximumAttempts = max(1, (int)($body['maximumAttempts'] ?? 5));
    $ts = iso_now_iso();

    $pdo = iso_db();
    $pdo->beginTransaction();
    try {
        $exStmt = $pdo->prepare('SELECT createdAt FROM assessments WHERE id = ? LIMIT 1');
        $exStmt->execute([$id]);
        $exRow = $exStmt->fetch();
        $createdAt = $exRow ? (string)$exRow['createdAt'] : $ts;

        $upsert = $pdo->prepare(
            'INSERT INTO assessments (id, title, description, courseId, lessonId, difficulty, duration, passingScore, maximumAttempts, status, createdAt, updatedAt)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                title = VALUES(title), description = VALUES(description), courseId = VALUES(courseId), lessonId = VALUES(lessonId),
                difficulty = VALUES(difficulty), duration = VALUES(duration), passingScore = VALUES(passingScore),
                maximumAttempts = VALUES(maximumAttempts), status = VALUES(status), updatedAt = VALUES(updatedAt)'
        );
        $upsert->execute([
            $id,
            $title,
            iso_clean_string($body['description'] ?? '', 2000),
            iso_clean_string($body['courseId'] ?? '', 128),
            iso_clean_string($body['lessonId'] ?? '', 128),
            $difficulty,
            $duration,
            $passingScore,
            $maximumAttempts,
            $status,
            $createdAt,
            $ts,
        ]);

        if (is_array($body['questions'] ?? null)) {
            $delQ = $pdo->prepare('DELETE FROM assessment_questions WHERE assessmentId = ?');
            $delQ->execute([$id]);

            $insQ = $pdo->prepare(
                'INSERT INTO assessment_questions (id, assessmentId, question, questionType, options, correctAnswer, explanation, points, difficulty, sortOrder, status, createdAt, updatedAt)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            );
            foreach (array_values($body['questions']) as $idx => $q) {
                if (!is_array($q)) {
                    continue;
                }
                $qText = iso_clean_string($q['question'] ?? '', 2000);
                if ($qText === '') {
                    continue;
                }
                $qId = iso_is_valid_id($q['id'] ?? null) ? (string)$q['id'] : iso_gen_id('qst');
                $qType = in_array($q['questionType'] ?? '', ['multiple_choice', 'true_false', 'multiple_select', 'short_answer'], true)
                    ? (string)$q['questionType']
                    : 'multiple_choice';
                $qDiff = in_array($q['difficulty'] ?? '', ['Beginner', 'Intermediate', 'Advanced', 'Expert'], true)
                    ? (string)$q['difficulty']
                    : $difficulty;
                $insQ->execute([
                    $qId,
                    $id,
                    $qText,
                    $qType,
                    json_encode(iso_clean_string_array($q['options'] ?? [], 10, 400)),
                    iso_clean_string((string)($q['correctAnswer'] ?? ''), 1000),
                    iso_clean_string($q['explanation'] ?? '', 2000),
                    max(1, (int)($q['points'] ?? 1)),
                    $qDiff,
                    array_key_exists('order', $q) ? (int)$q['order'] : $idx,
                    $status,
                    $ts,
                    $ts,
                ]);
            }
        }

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }

    iso_audit_log($user['uid'], $user['email'], 'ASSESSMENT_SAVED', 'assessment', $id, "Saved assessment \"{$title}\"");
    $sel = $pdo->prepare('SELECT * FROM assessments WHERE id = ? LIMIT 1');
    $sel->execute([$id]);
    iso_json(iso_map_assessment_row($sel->fetch() ?: []), 201);
}

function iso_handle_assessments_delete(string $id): never
{
    $user = iso_require_admin();
    if (!iso_is_valid_id($id)) {
        iso_error('Invalid assessment ID.', 400);
    }

    $pdo = iso_db();
    $pdo->beginTransaction();
    try {
        $delQ = $pdo->prepare('DELETE FROM assessment_questions WHERE assessmentId = ?');
        $delQ->execute([$id]);
        $delA = $pdo->prepare('DELETE FROM assessments WHERE id = ?');
        $delA->execute([$id]);
        iso_prune_deleted_ids_from_progress([], [$id]);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }

    iso_audit_log($user['uid'], $user['email'], 'ASSESSMENT_DELETED', 'assessment', $id, 'Deleted assessment');
    iso_json(['deleted' => true, 'id' => $id]);
}

function iso_handle_assessments_submit(string $id): never
{
    iso_require_csrf_protection();
    iso_rate_limit('submit_quiz', 30, 60);

    if (!iso_is_valid_id($id)) {
        iso_error('Invalid assessment ID.', 400);
    }

    $adminUser = iso_optional_auth();
    $isAdmin = $adminUser !== null;
    $pdo = iso_db();

    $aStmt = $pdo->prepare('SELECT * FROM assessments WHERE id = ? LIMIT 1');
    $aStmt->execute([$id]);
    $assessment = $aStmt->fetch();
    if (!$assessment || (($assessment['status'] ?? '') !== 'published' && !$isAdmin)) {
        iso_error('Assessment not found.', 404);
    }

    $body = iso_read_json_body();
    $visitorId = iso_is_valid_id($body['visitorId'] ?? null) ? (string)$body['visitorId'] : 'public_visitor';
    $learnerId = $adminUser['uid'] ?? $visitorId;

    $cntStmt = $pdo->prepare('SELECT COUNT(*) AS cnt FROM assessment_attempts WHERE studentId = ? AND assessmentId = ?');
    $cntStmt->execute([$learnerId, $id]);
    $attemptNumber = (int)($cntStmt->fetch()['cnt'] ?? 0) + 1;

    $qStmt = $isAdmin
        ? $pdo->prepare('SELECT * FROM assessment_questions WHERE assessmentId = ? ORDER BY sortOrder ASC')
        : $pdo->prepare("SELECT * FROM assessment_questions WHERE assessmentId = ? AND status = 'published' ORDER BY sortOrder ASC");
    $qStmt->execute([$id]);
    $activeQuestions = $qStmt->fetchAll();

    if (empty($activeQuestions)) {
        iso_error('No gradable questions configured for this assessment.', 400);
    }

    $submittedAnswers = is_array($body['answers'] ?? null) ? $body['answers'] : [];
    $timeTaken = max(0, (int)($body['timeTaken'] ?? 0));

    $pointsEarnedTotal = 0;
    $pointsPossibleTotal = 0;
    $feedback = [];

    foreach ($activeQuestions as $q) {
        $pts = max(1, (int)($q['points'] ?? 1));
        $pointsPossibleTotal += $pts;
        $expectedRaw = trim((string)($q['correctAnswer'] ?? ''));
        $explanation = (string)($q['explanation'] ?? '');
        $qId = (string)$q['id'];
        $submittedRaw = $submittedAnswers[$qId] ?? '';

        $isCorrect = false;
        if (($q['questionType'] ?? '') === 'multiple_select') {
            $expectedSet = array_values(array_filter(array_map(static fn(string $s): string => strtolower(trim($s)), explode('|', $expectedRaw))));
            sort($expectedSet);
            if (is_array($submittedRaw)) {
                $submittedArr = array_values(array_filter(array_map(static fn(mixed $s): string => strtolower(trim((string)$s)), $submittedRaw)));
            } else {
                $submittedArr = array_values(array_filter(array_map(static fn(string $s): string => strtolower(trim($s)), explode('|', (string)$submittedRaw))));
            }
            sort($submittedArr);
            $isCorrect = !empty($expectedSet) && $expectedSet === $submittedArr;
        } elseif (($q['questionType'] ?? '') === 'short_answer') {
            $accepted = array_values(array_filter(array_map(static fn(string $s): string => strtolower(trim($s)), explode('|', $expectedRaw))));
            $val = strtolower(trim((string)$submittedRaw));
            $isCorrect = in_array($val, $accepted, true);
        } else {
            $isCorrect = strtolower(trim((string)$submittedRaw)) === strtolower($expectedRaw);
        }

        $earned = $isCorrect ? $pts : 0;
        $pointsEarnedTotal += $earned;
        $feedback[] = [
            'questionId' => $qId,
            'question' => (string)$q['question'],
            'correct' => $isCorrect,
            'submittedAnswer' => $submittedRaw,
            'correctAnswer' => $expectedRaw,
            'explanation' => $explanation,
            'pointsEarned' => $earned,
            'pointsPossible' => $pts,
        ];
    }

    $passingThreshold = (int)($assessment['passingScore'] ?? 70);
    $percentage = $pointsPossibleTotal > 0 ? (int)round(($pointsEarnedTotal / $pointsPossibleTotal) * 100) : 0;
    $passed = $percentage >= $passingThreshold;
    $attemptId = iso_gen_id('att');
    $ts = iso_now_iso();

    $issuedCertificate = null;

    $pdo->beginTransaction();
    try {
        $insAtt = $pdo->prepare(
            'INSERT INTO assessment_attempts (id, studentId, assessmentId, assessmentTitle, submittedAnswers, score, percentage, passed, attemptNumber, timeTaken, submittedAt)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $insAtt->execute([
            $attemptId,
            $learnerId,
            $id,
            (string)$assessment['title'],
            json_encode($submittedAnswers, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
            $pointsEarnedTotal,
            $percentage,
            $passed ? 1 : 0,
            $attemptNumber,
            $timeTaken,
            $ts,
        ]);

        if ($passed) {
            $studentName = iso_clean_string($body['studentName'] ?? '', 120) ?: ($adminUser['name'] ?? 'Security Learner');
            $existingCert = null;
            if ($learnerId !== 'public_visitor') {
                $cStmt = $pdo->prepare(
                    "SELECT * FROM certificates WHERE studentId = ? AND assessmentId = ? AND studentName = ? AND verificationStatus != 'revoked' LIMIT 1"
                );
                $cStmt->execute([$learnerId, $id, $studentName]);
                $existingCert = $cStmt->fetch() ?: null;
            }

            if ($existingCert !== null) {
                $existingCert['score'] = (int)$existingCert['score'];
                $issuedCertificate = $existingCert;
            } else {
                $certificateId = 'CERT-ISO-' . gmdate('Y') . '-' . strtoupper(bin2hex(random_bytes(3)));
                $insCert = $pdo->prepare(
                    "INSERT INTO certificates (id, certificateId, studentId, courseId, assessmentId, studentName, courseTitle, score, issueDate, verificationStatus)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'verified')"
                );
                $insCert->execute([
                    $certificateId,
                    $certificateId,
                    $learnerId,
                    (string)($assessment['courseId'] ?? ''),
                    $id,
                    $studentName,
                    (string)$assessment['title'],
                    $percentage,
                    $ts,
                ]);
                $c2 = $pdo->prepare('SELECT * FROM certificates WHERE certificateId = ? LIMIT 1');
                $c2->execute([$certificateId]);
                $rowCert = $c2->fetch();
                if ($rowCert) {
                    $rowCert['score'] = (int)$rowCert['score'];
                    $issuedCertificate = $rowCert;
                }
            }
        }

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }

    iso_json([
        'attemptId' => $attemptId,
        'score' => $pointsEarnedTotal,
        'pointsPossible' => $pointsPossibleTotal,
        'percentage' => $percentage,
        'passed' => $passed,
        'passingScore' => $passingThreshold,
        'attemptNumber' => $attemptNumber,
        'feedback' => $feedback,
        'certificate' => $issuedCertificate,
    ]);
}
