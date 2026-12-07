<?php
declare(strict_types=1);

function iso_client_ip(): string
{
    $forwarded = (string)($_SERVER['HTTP_X_FORWARDED_FOR'] ?? '');
    if ($forwarded !== '') {
        $first = trim(explode(',', $forwarded)[0]);
        if ($first !== '') {
            return substr($first, 0, 64);
        }
    }
    return substr((string)($_SERVER['REMOTE_ADDR'] ?? 'unknown'), 0, 64);
}

/**
 * Persistent MySQL-backed rate limiter (serverless/shared-hosting safe across requests).
 */
function iso_rate_limit(string $keyPrefix, int $maxHits, int $windowSeconds): void
{
    $pdo = iso_db();
    $rateKey = substr($keyPrefix . ':' . hash('sha256', iso_client_ip()), 0, 191);
    $now = time();
    $nextReset = $now + $windowSeconds;

    $pdo->beginTransaction();
    try {
        // Opportunistic cleanup of expired buckets (~5% of requests)
        if (random_int(1, 20) === 1) {
            $cleanStmt = $pdo->prepare('DELETE FROM rate_limits WHERE reset_at < ?');
            $cleanStmt->execute([$now]);
        }

        $sel = $pdo->prepare('SELECT hit_count, reset_at FROM rate_limits WHERE rate_key = ? FOR UPDATE');
        $sel->execute([$rateKey]);
        $row = $sel->fetch();

        if (!$row || (int)$row['reset_at'] <= $now) {
            $upsert = $pdo->prepare(
                'INSERT INTO rate_limits (rate_key, hit_count, reset_at) VALUES (?, 1, ?)
                 ON DUPLICATE KEY UPDATE hit_count = 1, reset_at = VALUES(reset_at)'
            );
            $upsert->execute([$rateKey, $nextReset]);
            $pdo->commit();
            return;
        }

        if ((int)$row['hit_count'] >= $maxHits) {
            $pdo->rollBack();
            iso_error('Too many requests. Please slow down and try again shortly.', 429);
        }

        $upd = $pdo->prepare('UPDATE rate_limits SET hit_count = hit_count + 1 WHERE rate_key = ?');
        $upd->execute([$rateKey]);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}
