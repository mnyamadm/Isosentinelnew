<?php
declare(strict_types=1);

function iso_is_valid_id(mixed $val): bool
{
    return is_string($val) && strlen($val) >= 1 && strlen($val) <= 128 && preg_match('/^[a-zA-Z0-9_-]+$/', $val) === 1;
}

function iso_clean_string(mixed $val, int $maxLen = 500): string
{
    if (!is_string($val)) {
        return '';
    }
    $trimmed = trim($val);
    if (function_exists('mb_substr')) {
        return mb_substr($trimmed, 0, $maxLen, 'UTF-8');
    }
    return substr($trimmed, 0, $maxLen);
}

function iso_clean_string_array(mixed $val, int $maxItems = 25, int $maxLen = 200): array
{
    if (!is_array($val)) {
        return [];
    }
    $out = [];
    foreach ($val as $item) {
        $cleaned = iso_clean_string($item, $maxLen);
        if ($cleaned !== '') {
            $out[] = $cleaned;
            if (count($out) >= $maxItems) {
                break;
            }
        }
    }
    return $out;
}

function iso_is_valid_email(string $email): bool
{
    return strlen($email) >= 3 && strlen($email) <= 254 && filter_var($email, FILTER_VALIDATE_EMAIL) !== false;
}

function iso_is_safe_http_url(string $raw): bool
{
    if ($raw === '') {
        return false;
    }
    if (str_starts_with($raw, '/uploads/') && !str_contains($raw, '..') && !preg_match('/[\r\n\0]/', $raw)) {
        return true;
    }
    $parts = parse_url($raw);
    if (!is_array($parts)) {
        return false;
    }
    $scheme = strtolower((string)($parts['scheme'] ?? ''));
    return ($scheme === 'https' || $scheme === 'http') && !empty($parts['host']);
}

function iso_slugify(string $value): string
{
    $s = strtolower(trim($value));
    $s = preg_replace('/[^a-z0-9\s-]/', '', $s) ?? '';
    $s = preg_replace('/\s+/', '-', $s) ?? '';
    $s = preg_replace('/-+/', '-', $s) ?? '';
    $s = trim($s, '-');
    $s = substr($s, 0, 140);
    return $s !== '' ? $s : ('item-' . time());
}

function iso_sanitize_inline_style(string $rawStyle): string
{
    $safeParts = [];
    foreach (explode(';', $rawStyle) as $decl) {
        $idx = strpos($decl, ':');
        if ($idx === false || $idx <= 0) {
            continue;
        }
        $prop = strtolower(trim(substr($decl, 0, $idx)));
        $val = trim(substr($decl, $idx + 1));
        if ($val === '' || preg_match('/url\s*\(|expression|javascript:|vbscript:|@import|-moz-binding/i', $val) === 1) {
            continue;
        }
        if (($prop === 'color' || $prop === 'background-color') &&
            preg_match('/^(#[0-9a-fA-F]{3,8}|rgba?\([\d\s,.]+\)|[a-zA-Z]{2,24})$/', $val) === 1
        ) {
            $safeParts[] = $prop . ': ' . $val;
        } elseif ($prop === 'text-align' && preg_match('/^(left|center|right|justify)$/', $val) === 1) {
            $safeParts[] = $prop . ': ' . $val;
        } elseif ($prop === 'font-family' && preg_match('/^[a-zA-Z0-9\s,\'"-]{1,100}$/', $val) === 1) {
            $safeParts[] = $prop . ': ' . $val;
        } elseif ($prop === 'font-size' && preg_match('/^\d{1,3}(\.\d+)?(px|rem|em)$/', $val) === 1) {
            $safeParts[] = $prop . ': ' . $val;
        } elseif ($prop === 'font-weight' && preg_match('/^(normal|bold|[1-9]00)$/', $val) === 1) {
            $safeParts[] = $prop . ': ' . $val;
        } elseif ($prop === 'line-height' && preg_match('/^(\d(\.\d{1,2})?|\d{1,3}px)$/', $val) === 1) {
            $safeParts[] = $prop . ': ' . $val;
        } elseif (($prop === 'margin-bottom' || $prop === 'padding-bottom') && preg_match('/^\d{1,3}(\.\d+)?(px|rem|em)$/', $val) === 1) {
            $safeParts[] = $prop . ': ' . $val;
        }
    }
    return implode('; ', $safeParts);
}

function iso_sanitize_html_basic(string $html): string
{
    $s = substr($html, 0, 600000);
    $s = preg_replace('/<script[\s\S]*?<\/script>/i', '', $s) ?? $s;
    $s = preg_replace('/<style[\s\S]*?<\/style>/i', '', $s) ?? $s;
    $s = preg_replace('/<iframe[\s\S]*?<\/iframe>/i', '', $s) ?? $s;
    $s = preg_replace('/<iframe[^>]*>/i', '', $s) ?? $s;
    $s = preg_replace('/<object[\s\S]*?<\/object>/i', '', $s) ?? $s;
    $s = preg_replace('/<svg[\s\S]*?<\/svg>/i', '', $s) ?? $s;
    $s = preg_replace('/<math[\s\S]*?<\/math>/i', '', $s) ?? $s;
    $s = preg_replace('/<form[\s\S]*?<\/form>/i', '', $s) ?? $s;
    $s = preg_replace('/<(embed|input|textarea|button|meta|link|base|noscript|applet|frame|frameset)[^>]*>/i', '', $s) ?? $s;
    $s = preg_replace('/\son[a-z]+\s*=\s*("[^"]*"|\'[^\']*\'|[^\s>]+)/i', '', $s) ?? $s;
    $s = preg_replace('/\ssrcdoc\s*=\s*("[^"]*"|\'[^\']*\'|[^\s>]+)/i', '', $s) ?? $s;
    $s = preg_replace('/(href|src|poster|action|formaction|data-src|data-poster)\s*=\s*([\'"])\s*(javascript|vbscript|data:text\/html):[^\'"]*\2/i', '$1="#"', $s) ?? $s;
    $s = preg_replace('/(href|src|poster|action|formaction|data-src|data-poster)\s*=\s*(javascript|vbscript):[^\s>]*/i', '$1="#"', $s) ?? $s;
    $s = preg_replace_callback(
        '/\sstyle\s*=\s*([\'"])([\s\S]*?)\1/i',
        static function (array $m): string {
            $cleaned = iso_sanitize_inline_style($m[2]);
            return $cleaned !== '' ? (' style=' . $m[1] . $cleaned . $m[1]) : '';
        },
        $s
    ) ?? $s;

    return $s;
}

function iso_strip_html_tags(string $html): string
{
    $s = preg_replace('/<[^>]+>/', ' ', $html) ?? $html;
    $s = str_ireplace('&nbsp;', ' ', $s);
    $s = preg_replace('/\s+/', ' ', $s) ?? $s;
    return trim($s);
}

function iso_sanitize_attachment_list(mixed $raw): array
{
    if (!is_array($raw)) {
        return [];
    }
    $out = [];
    foreach (array_slice($raw, 0, 25) as $item) {
        if (!is_array($item)) {
            continue;
        }
        $url = iso_clean_string($item['url'] ?? '', 1000);
        if (!iso_is_safe_http_url($url)) {
            continue;
        }
        $out[] = [
            'id' => iso_is_valid_id($item['id'] ?? null) ? $item['id'] : ('att_' . (count($out) + 1)),
            'name' => iso_clean_string($item['name'] ?? '', 160) ?: 'Attachment',
            'url' => $url,
            'storagePath' => iso_clean_string($item['storagePath'] ?? '', 400),
            'mimeType' => iso_clean_string($item['mimeType'] ?? '', 120) ?: 'application/octet-stream',
            'size' => max(0, (int)($item['size'] ?? 0)),
        ];
    }
    return $out;
}

function iso_verify_image_signature(string $filePath, string $ext): bool
{
    $fh = @fopen($filePath, 'rb');
    if ($fh === false) {
        return false;
    }
    $bytes = fread($fh, 16);
    fclose($fh);
    if ($bytes === false || $bytes === '') {
        return false;
    }
    $hex = strtolower(bin2hex($bytes));
    $ext = strtolower($ext);

    return match ($ext) {
        '.png' => str_starts_with($hex, '89504e470d0a1a0a'),
        '.jpg', '.jpeg' => str_starts_with($hex, 'ffd8ff'),
        '.gif' => str_starts_with($hex, '474946383761') || str_starts_with($hex, '474946383961'),
        '.webp' => strlen($bytes) >= 12 && substr($bytes, 0, 4) === 'RIFF' && substr($bytes, 8, 4) === 'WEBP',
        default => false,
    };
}

function iso_detect_external_provider(string $url): string
{
    $host = strtolower((string)(parse_url($url, PHP_URL_HOST) ?? ''));
    if ($host === '') {
        return 'External URL';
    }
    if (str_contains($host, 'youtube.com') || str_contains($host, 'youtu.be')) {
        return 'YouTube';
    }
    if (str_contains($host, 'vimeo.com')) {
        return 'Vimeo';
    }
    if (str_contains($host, 'drive.google.com') || str_contains($host, 'docs.google.com')) {
        return 'Google Drive';
    }
    if (str_contains($host, 'dropbox.com')) {
        return 'Dropbox';
    }
    if (str_contains($host, 'onedrive.live.com') || str_contains($host, '1drv.ms') || str_contains($host, 'sharepoint.com')) {
        return 'OneDrive';
    }
    if (str_contains($host, 'github.com') || str_contains($host, 'githubusercontent.com')) {
        return 'GitHub';
    }
    return $host;
}
