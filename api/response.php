<?php
declare(strict_types=1);

function iso_json(mixed $data, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
    echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

function iso_error(string $message, int $status = 400, array $extra = []): never
{
    iso_json(array_merge(['error' => $message], $extra), $status);
}

function iso_read_json_body(): array
{
    static $parsed = null;
    if ($parsed !== null) {
        return $parsed;
    }
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        $parsed = [];
        return $parsed;
    }
    $decoded = json_decode($raw, true);
    $parsed = is_array($decoded) ? $decoded : [];
    return $parsed;
}

function iso_now_iso(): string
{
    return gmdate('Y-m-d\TH:i:s.000\Z');
}

function iso_gen_id(string $prefix): string
{
    return $prefix . '_' . bin2hex(random_bytes(8));
}

function iso_json_decode_array(mixed $raw, array $fallback = []): array
{
    if (is_array($raw)) {
        return $raw;
    }
    if (!is_string($raw) || $raw === '') {
        return $fallback;
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : $fallback;
}

function iso_default_site_settings(): array
{
    return [
        'platformName' => 'ISOSENTINEL',
        'tagline' => 'Cyber Security Academy',
        'heroHeading' => 'Master the Art of Cyber Security',
        'heroSubheading' => 'Access premium learning resources, hands-on tutorials, and real-world scenarios. ISOSENTINEL is your gateway to becoming a professional security expert.',
        'contactEmail' => 'isosentinel@gmail.com',
        'contactWhatsApp' => '+255 626 425 950',
        'headquarters' => 'Arusha, Tanzania',
        'marqueeText' => 'Welcome To Cyber Security Platform • ISO-SENTINEL ACADEMY',
        'maintenanceMode' => false,
        'allowStudentRegistration' => false,
        'defaultPassingScore' => 70,
        'certificateIssuerTitle' => 'Director of Academy Intelligence',
    ];
}

function iso_audit_log(
    string $actorId,
    string $actorEmail,
    string $action,
    string $resourceType,
    string $resourceId,
    string $details
): void {
    try {
        $pdo = iso_db();
        $stmt = $pdo->prepare(
            'INSERT INTO activity_logs (id, actorId, actorEmail, action, resourceType, resourceId, details, createdAt)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([
            iso_gen_id('log'),
            $actorId,
            iso_clean_string($actorEmail, 191),
            iso_clean_string($action, 120),
            iso_clean_string($resourceType, 80),
            iso_clean_string($resourceId, 128),
            iso_clean_string($details, 1000),
            iso_now_iso(),
        ]);
    } catch (Throwable) {
        // Never crash primary request on audit write failure
    }
}
