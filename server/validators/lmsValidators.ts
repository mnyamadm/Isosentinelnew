export function isValidId(val: unknown): val is string {
  return typeof val === 'string' && val.length >= 1 && val.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(val);
}

export function cleanString(val: unknown, maxLen = 500): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

export function cleanStringArray(val: unknown, maxItems = 25, maxLen = 200): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .map((item) => cleanString(item, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

export function isValidEmail(email: string): boolean {
  return email.length >= 3 && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function isSafeHttpUrl(raw: string): boolean {
  if (!raw) return false;
  if (raw.startsWith('/uploads/') && !raw.includes('..') && !/[\r\n\0]/.test(raw)) {
    return true;
  }
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export function slugifyServer(value: string): string {
  return (
    value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 140) || `item-${Date.now()}`
  );
}

function sanitizeInlineStyleAttr(rawStyle: string): string {
  const safeParts: string[] = [];
  for (const decl of rawStyle.split(';')) {
    const idx = decl.indexOf(':');
    if (idx <= 0) continue;
    const prop = decl.slice(0, idx).trim().toLowerCase();
    const val = decl.slice(idx + 1).trim();
    if (!val || /url\s*\(|expression|javascript:|vbscript:|@import|-moz-binding/i.test(val)) {
      continue;
    }
    if (
      (prop === 'color' || prop === 'background-color') &&
      /^(#[0-9a-fA-F]{3,8}|rgba?\([\d\s,.]+\)|[a-zA-Z]{2,24})$/.test(val)
    ) {
      safeParts.push(`${prop}: ${val}`);
    } else if (prop === 'text-align' && /^(left|center|right|justify)$/.test(val)) {
      safeParts.push(`${prop}: ${val}`);
    } else if (prop === 'font-family' && /^[a-zA-Z0-9\s,'"-]{1,100}$/.test(val)) {
      safeParts.push(`${prop}: ${val}`);
    } else if (prop === 'font-size' && /^\d{1,3}(\.\d+)?(px|rem|em)$/.test(val)) {
      safeParts.push(`${prop}: ${val}`);
    } else if (prop === 'font-weight' && /^(normal|bold|[1-9]00)$/.test(val)) {
      safeParts.push(`${prop}: ${val}`);
    } else if (prop === 'line-height' && /^(\d(\.\d{1,2})?|\d{1,3}px)$/.test(val)) {
      safeParts.push(`${prop}: ${val}`);
    } else if ((prop === 'margin-bottom' || prop === 'padding-bottom') && /^\d{1,3}(\.\d+)?(px|rem|em)$/.test(val)) {
      safeParts.push(`${prop}: ${val}`);
    }
  }
  return safeParts.join('; ');
}

export function sanitizeHtmlBasic(html: string): string {
  return html
    .slice(0, 600000)
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, '')
    .replace(/<iframe[^>]*>/gi, '')
    .replace(/<object[\s\S]*?>[\s\S]*?<\/object>/gi, '')
    .replace(/<svg[\s\S]*?>[\s\S]*?<\/svg>/gi, '')
    .replace(/<math[\s\S]*?>[\s\S]*?<\/math>/gi, '')
    .replace(/<form[\s\S]*?>[\s\S]*?<\/form>/gi, '')
    .replace(/<(embed|input|textarea|button|meta|link|base|noscript|applet|frame|frameset)[^>]*>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\ssrcdoc\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src|poster|action|formaction|data-src|data-poster)\s*=\s*(['"])\s*(javascript|vbscript|data:text\/html):[^'"]*\2/gi, '$1="#"')
    .replace(/(href|src|poster|action|formaction|data-src|data-poster)\s*=\s*(javascript|vbscript):[^\s>]*/gi, '$1="#"')
    .replace(/\sstyle\s*=\s*(['"])([\s\S]*?)\1/gi, (_m, quote: string, content: string) => {
      const cleaned = sanitizeInlineStyleAttr(content);
      return cleaned ? ` style=${quote}${cleaned}${quote}` : '';
    });
}

export function stripHtmlTags(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface SafeAttachment {
  id: string;
  name: string;
  url: string;
  storagePath: string;
  mimeType: string;
  size: number;
}

export function sanitizeAttachmentList(raw: unknown): SafeAttachment[] {
  if (!Array.isArray(raw)) return [];
  const out: SafeAttachment[] = [];
  for (const item of raw.slice(0, 25)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const url = cleanString(rec.url, 1000);
    if (!isSafeHttpUrl(url)) continue;
    out.push({
      id: isValidId(rec.id) ? rec.id : `att_${out.length + 1}`,
      name: cleanString(rec.name, 160) || 'Attachment',
      url,
      storagePath: cleanString(rec.storagePath, 400),
      mimeType: cleanString(rec.mimeType, 120) || 'application/octet-stream',
      size: Math.max(0, Number(rec.size || 0) || 0),
    });
  }
  return out;
}

/**
 * Verify binary magic signatures on uploaded buffers so spoofed extensions or MIME headers are rejected.
 */
export function verifyFileContentSignature(buffer: Buffer, ext: string, mime: string): boolean {
  if (!buffer || buffer.length === 0) return false;
  const hex = buffer.subarray(0, 16).toString('hex').toLowerCase();
  const normalizedExt = ext.toLowerCase();
  const normalizedMime = mime.toLowerCase();

  // Images
  if (normalizedExt === '.png' || normalizedMime === 'image/png') {
    return hex.startsWith('89504e470d0a1a0a');
  }
  if (
    normalizedExt === '.jpg' ||
    normalizedExt === '.jpeg' ||
    normalizedMime === 'image/jpeg' ||
    normalizedMime === 'image/jpg'
  ) {
    return hex.startsWith('ffd8ff');
  }
  if (normalizedExt === '.gif' || normalizedMime === 'image/gif') {
    return hex.startsWith('474946383761') || hex.startsWith('474946383961');
  }
  if (normalizedExt === '.webp' || normalizedMime === 'image/webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }

  // Documents
  if (normalizedExt === '.pdf' || normalizedMime === 'application/pdf') {
    return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (
    normalizedExt === '.zip' ||
    normalizedExt === '.docx' ||
    normalizedExt === '.pptx' ||
    normalizedExt === '.xlsx' ||
    normalizedMime === 'application/zip' ||
    normalizedMime === 'application/x-zip-compressed' ||
    normalizedMime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    normalizedMime === 'application/vnd.openxmlformats-officedocument.presentationml.presentation' ||
    normalizedMime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ) {
    return hex.startsWith('504b0304') || hex.startsWith('504b0506') || hex.startsWith('504b0708');
  }
  if (normalizedExt === '.doc' || normalizedMime === 'application/msword') {
    return hex.startsWith('d0cf11e0a1b11ae1');
  }
  if (normalizedExt === '.txt' || normalizedExt === '.md' || normalizedExt === '.csv') {
    // Reject binary null bytes and executable/script payloads disguised as plain text
    const sample = buffer.subarray(0, 4096);
    if (sample.includes(0)) return false;
    const text = sample.toString('utf8').toLowerCase();
    if (text.includes('<script') || text.includes('<?php')) return false;
    return true;
  }

  // Videos (MP4, MOV, M4V, 3GP use ISO BMFF 'ftyp'; WebM & MKV use Matroska EBML; OGG uses OggS)
  if (
    normalizedExt === '.mp4' ||
    normalizedExt === '.mov' ||
    normalizedExt === '.m4v' ||
    normalizedExt === '.3gp' ||
    normalizedMime === 'video/mp4' ||
    normalizedMime === 'video/quicktime' ||
    normalizedMime === 'video/x-m4v' ||
    normalizedMime === 'video/3gpp'
  ) {
    return buffer.length >= 12 && buffer.subarray(4, 8).toString('ascii') === 'ftyp';
  }
  if (
    normalizedExt === '.webm' ||
    normalizedExt === '.mkv' ||
    normalizedMime === 'video/webm' ||
    normalizedMime === 'video/x-matroska'
  ) {
    return hex.startsWith('1a45dfa3');
  }
  if (normalizedExt === '.ogg' || normalizedMime === 'video/ogg') {
    return buffer.subarray(0, 4).toString('ascii') === 'OggS';
  }

  return false;
}
