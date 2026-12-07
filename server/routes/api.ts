import express, { Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { env } from '../config/env.js';
import {
  AuthedRequest,
  clearSessionCookie,
  createSessionToken,
  hashPassword,
  optionalAuth,
  rateLimit,
  requireAdmin,
  setSessionCookie,
  timingSafeSecretMatch,
  verifyPassword,
} from '../middleware/auth.js';
import {
  DATA_DIR,
  DEFAULT_SITE_SETTINGS,
  UPLOADS_ROOT,
  createDatabaseBackup,
  db,
  listDatabaseBackups,
  resolveSafeUploadPath,
  safeJsonParse,
} from '../db/sqlite.js';
import {
  cleanString,
  cleanStringArray,
  isSafeHttpUrl,
  isValidEmail,
  isValidId,
  sanitizeAttachmentList,
  sanitizeHtmlBasic,
  slugifyServer,
  stripHtmlTags,
  verifyFileContentSignature,
} from '../validators/lmsValidators.js';

export const apiRouter = express.Router();

const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 150 * 1024 * 1024 },
});

const ALLOWED_IMAGE_MIME = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']);
const ALLOWED_IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);
const ALLOWED_DOC_MIME = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/msword',
  'text/plain',
  'text/markdown',
  'text/x-markdown',
  'text/csv',
  'application/csv',
  'application/zip',
  'application/x-zip-compressed',
]);
const ALLOWED_DOC_EXT = new Set(['.pdf', '.docx', '.pptx', '.xlsx', '.doc', '.txt', '.md', '.csv', '.zip']);
const ALLOWED_VIDEO_MIME = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/ogg',
  'video/x-m4v',
  'video/3gpp',
  'video/x-matroska',
]);
const ALLOWED_VIDEO_EXT = new Set(['.mp4', '.webm', '.mov', '.ogg', '.m4v', '.3gp', '.mkv']);
const GENERIC_GALLERY_MIME = new Set(['', 'application/octet-stream']);

const EXT_CANONICAL_MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.doc': 'application/msword',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.csv': 'text/csv',
  '.zip': 'application/zip',
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.m4v': 'video/mp4',
  '.3gp': 'video/3gpp',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.ogg': 'video/ogg',
};

function classifyAndValidateUpload(
  file: Express.Multer.File,
  requestedFolder: string
): { error?: string; resolvedFolder?: 'cms-media' | 'lesson-docs' | 'course-assets' | 'videos'; canonicalMime?: string } {
  const rawMime = (file.mimetype || '').toLowerCase().split(';')[0].trim();
  const ext = path.extname(file.originalname || '').toLowerCase();

  if (BLOCKED_EXT.has(ext)) {
    return { error: `File extension "${ext}" is blocked for security reasons.` };
  }

  const isGenericMime = GENERIC_GALLERY_MIME.has(rawMime);
  const isImage = ALLOWED_IMAGE_EXT.has(ext) && (ALLOWED_IMAGE_MIME.has(rawMime) || isGenericMime);
  const isDoc = ALLOWED_DOC_EXT.has(ext) && (ALLOWED_DOC_MIME.has(rawMime) || isGenericMime);
  const isVideo = ALLOWED_VIDEO_EXT.has(ext) && (ALLOWED_VIDEO_MIME.has(rawMime) || isGenericMime);

  let targetFolder: 'cms-media' | 'lesson-docs' | 'course-assets' | 'videos';
  if (requestedFolder === 'auto' || requestedFolder === 'gallery') {
    if (isVideo) {
      targetFolder = 'videos';
    } else if (isDoc) {
      targetFolder = 'lesson-docs';
    } else if (isImage) {
      targetFolder = 'cms-media';
    } else {
      return {
        error:
          'Unsupported file format. Upload images (PNG, JPG, WEBP, GIF), documents (PDF, DOCX, PPTX, XLSX, TXT, MD, CSV, ZIP), or videos (MP4, MOV, M4V, WebM, OGG, 3GP, MKV).',
      };
    }
  } else if (requestedFolder === 'videos') {
    if (!isVideo) {
      return { error: 'Only MP4, MOV, M4V, WebM, OGG, 3GP, or MKV videos are allowed.' };
    }
    targetFolder = 'videos';
  } else if (requestedFolder === 'lesson-docs') {
    if (!isDoc && !isImage) {
      return {
        error: 'Unsupported document format. Allowed: PDF, DOCX, PPTX, XLSX, DOC, TXT, MD, CSV, ZIP, or PNG/JPG/WEBP/GIF images.',
      };
    }
    targetFolder = 'lesson-docs';
  } else if (requestedFolder === 'cms-media' || requestedFolder === 'course-assets') {
    if (!isImage) {
      return { error: 'Only PNG, JPG, JPEG, WEBP, or GIF images are allowed.' };
    }
    targetFolder = requestedFolder;
  } else {
    return { error: 'Invalid upload folder.' };
  }

  if (targetFolder === 'videos' && file.size > 150 * 1024 * 1024) {
    return { error: 'Video exceeds 150 MB limit.' };
  }
  if (targetFolder === 'lesson-docs' && file.size > 25 * 1024 * 1024) {
    return { error: 'Document exceeds 25 MB limit.' };
  }
  if ((targetFolder === 'cms-media' || targetFolder === 'course-assets') && file.size > 15 * 1024 * 1024) {
    return { error: 'Image exceeds 15 MB limit.' };
  }

  const canonicalMime = EXT_CANONICAL_MIME[ext] || (rawMime && !isGenericMime ? rawMime : 'application/octet-stream');
  if (!verifyFileContentSignature(file.buffer, ext, canonicalMime)) {
    return { error: 'Uploaded file signature does not match its declared file type.' };
  }

  return { resolvedFolder: targetFolder, canonicalMime };
}
const BLOCKED_EXT = new Set([
  '.svg',
  '.html',
  '.htm',
  '.xhtml',
  '.js',
  '.mjs',
  '.cjs',
  '.php',
  '.sh',
  '.bat',
  '.cmd',
  '.exe',
  '.dll',
  '.ps1',
]);

function genId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function writeAuditLog(
  actorId: string,
  actorEmail: string,
  action: string,
  resourceType: string,
  resourceId: string,
  details: string
) {
  try {
    db.prepare(
      `INSERT INTO activity_logs (id, actorId, actorEmail, action, resourceType, resourceId, details, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      genId('log'),
      actorId,
      cleanString(actorEmail, 254),
      cleanString(action, 120),
      cleanString(resourceType, 80),
      cleanString(resourceId, 128),
      cleanString(details, 1000),
      nowIso()
    );
  } catch (err) {
    console.warn('Audit log write warning:', err instanceof Error ? err.message : err);
  }
}

function getSiteSettingsObj() {
  const row = db.prepare('SELECT data, updatedAt FROM site_settings WHERE id = ?').get('public') as
    | { data: string; updatedAt: string }
    | undefined;
  const parsed = row ? safeJsonParse<Record<string, unknown>>(row.data, {}) : {};
  return {
    ...DEFAULT_SITE_SETTINGS,
    ...parsed,
    updatedAt: row?.updatedAt || nowIso(),
  };
}

function mapUserProfile(row: Record<string, unknown>) {
  return {
    uid: String(row.uid || ''),
    fullName: String(row.fullName || ''),
    email: String(row.email || ''),
    photoURL: String(row.photoURL || ''),
    role: String(row.role || 'student'),
    accountStatus: String(row.accountStatus || 'active'),
    bio: String(row.bio || ''),
    adminNotes: String(row.adminNotes || ''),
    enrolledCourseIds: safeJsonParse<string[]>(row.enrolledCourseIds, []),
    createdAt: String(row.createdAt || ''),
    updatedAt: String(row.updatedAt || ''),
    lastLoginAt: String(row.lastLoginAt || ''),
  };
}

function mapCourse(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    title: String(row.title),
    slug: String(row.slug),
    shortDescription: String(row.shortDescription || ''),
    description: String(row.description || ''),
    categoryIds: safeJsonParse<string[]>(row.categoryIds, []),
    thumbnailUrl: String(row.thumbnailUrl || ''),
    icon: String(row.icon || 'Shield'),
    difficulty: String(row.difficulty || 'Beginner'),
    instructorId: String(row.instructorId || ''),
    instructorName: String(row.instructorName || ''),
    learningObjectives: safeJsonParse<string[]>(row.learningObjectives, []),
    prerequisites: safeJsonParse<string[]>(row.prerequisites, []),
    estimatedDuration: String(row.estimatedDuration || '4 Hours'),
    language: String(row.language || 'English'),
    displayOrder: Number(row.displayOrder || 0),
    seoTitle: String(row.seoTitle || ''),
    seoDescription: String(row.seoDescription || ''),
    status: String(row.status || 'draft'),
    publishedAt: row.publishedAt ? String(row.publishedAt) : undefined,
    createdAt: String(row.createdAt || ''),
    updatedAt: String(row.updatedAt || ''),
  };
}

function mapSubtopic(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    lessonId: String(row.lessonId),
    parentSubtopicId: row.parentSubtopicId ? String(row.parentSubtopicId) : null,
    title: String(row.title),
    slug: String(row.slug),
    description: String(row.description || ''),
    contentJSON: safeJsonParse<Record<string, unknown>>(row.contentJSON, {}),
    sanitizedContentHTML: String(row.sanitizedContentHTML || ''),
    icon: String(row.icon || 'FileText'),
    attachments: safeJsonParse<unknown[]>(row.attachments, []),
    sortOrder: Number(row.sortOrder || 0),
    status: String(row.status || 'draft'),
    publishedAt: row.publishedAt ? String(row.publishedAt) : undefined,
    createdAt: String(row.createdAt || ''),
    updatedAt: String(row.updatedAt || ''),
  };
}

function getLessonSubtopicsFiltered(lessonId: string, includeUnpublished: boolean) {
  const rows = db
    .prepare('SELECT * FROM subtopics WHERE lessonId = ? ORDER BY sortOrder ASC, createdAt ASC')
    .all(lessonId) as Array<Record<string, unknown>>;
  const mapped = rows.map(mapSubtopic);
  if (includeUnpublished) return mapped;

  const publishedIds = new Set(mapped.filter((s) => s.status === 'published').map((s) => s.id));
  return mapped.filter((s) => {
    if (s.status !== 'published') return false;
    // Ensure ancestors in nested hierarchy are also published
    let cursor = s.parentSubtopicId;
    const seen = new Set<string>();
    while (cursor) {
      if (seen.has(cursor) || !publishedIds.has(cursor)) return false;
      seen.add(cursor);
      const parent = mapped.find((p) => p.id === cursor);
      cursor = parent?.parentSubtopicId || null;
    }
    return true;
  });
}

function mapLesson(row: Record<string, unknown>, options?: { includeSubtopics?: boolean; includeUnpublished?: boolean }) {
  const lessonId = String(row.id);
  const includeUnpublished = Boolean(options?.includeUnpublished);
  const subtopicsList = getLessonSubtopicsFiltered(lessonId, includeUnpublished);

  return {
    id: lessonId,
    courseId: String(row.courseId || ''),
    categoryId: String(row.categoryId),
    title: String(row.title),
    subtitle: String(row.subtitle || ''),
    slug: String(row.slug),
    description: String(row.description || ''),
    introHTML: String(row.introHTML || ''),
    coverImage: String(row.coverImage || ''),
    difficulty: String(row.difficulty || 'Intermediate'),
    seoDescription: String(row.seoDescription || ''),
    relatedLessonIds: safeJsonParse<string[]>(row.relatedLessonIds, []),
    contentJSON: safeJsonParse<Record<string, unknown>>(row.contentJSON, {}),
    sanitizedContentHTML: String(row.sanitizedContentHTML || ''),
    attachments: safeJsonParse<unknown[]>(row.attachments, []),
    videoReferences: safeJsonParse<string[]>(row.videoReferences, []),
    learningObjectives: safeJsonParse<string[]>(row.learningObjectives, []),
    lessonOrder: Number(row.lessonOrder || 0),
    estimatedDuration: String(row.estimatedDuration || '25 mins'),
    tags: safeJsonParse<string[]>(row.tags, []),
    icon: String(row.icon || 'Terminal'),
    status: String(row.status || 'draft'),
    authorId: String(row.authorId || ''),
    authorName: String(row.authorName || ''),
    subtopicCount: subtopicsList.length,
    ...(options?.includeSubtopics ? { subtopics: subtopicsList } : {}),
    publishedAt: row.publishedAt ? String(row.publishedAt) : undefined,
    createdAt: String(row.createdAt || ''),
    updatedAt: String(row.updatedAt || ''),
  };
}

function ensureUniqueLessonSlug(requestedSlug: string, excludeId?: string): string {
  const base = slugifyServer(requestedSlug);
  const existsStmt = excludeId
    ? db.prepare('SELECT id FROM lessons WHERE slug = ? AND id != ?')
    : db.prepare('SELECT id FROM lessons WHERE slug = ?');
  let candidate = base;
  let counter = 2;
  while (excludeId ? existsStmt.get(candidate, excludeId) : existsStmt.get(candidate)) {
    candidate = `${base.slice(0, 125)}-${counter}`;
    counter++;
  }
  return candidate;
}

function ensureUniqueSubtopicSlug(lessonId: string, requestedSlug: string, excludeId?: string): string {
  const base = slugifyServer(requestedSlug);
  const existsStmt = excludeId
    ? db.prepare('SELECT id FROM subtopics WHERE lessonId = ? AND slug = ? AND id != ?')
    : db.prepare('SELECT id FROM subtopics WHERE lessonId = ? AND slug = ?');
  let candidate = base;
  let counter = 2;
  while (excludeId ? existsStmt.get(lessonId, candidate, excludeId) : existsStmt.get(lessonId, candidate)) {
    candidate = `${base.slice(0, 125)}-${counter}`;
    counter++;
  }
  return candidate;
}

function recordContentVersion(params: {
  entityType: 'lesson' | 'subtopic';
  entityId: string;
  title: string;
  subtitle?: string;
  description?: string;
  introHTML?: string;
  sanitizedContentHTML: string;
  contentJSON: string;
  attachments: string;
  metadataSnapshot: Record<string, unknown>;
  status: string;
  changeSummary: string;
  actorId: string;
  actorEmail: string;
}) {
  const maxRow = db
    .prepare('SELECT COALESCE(MAX(versionNumber), 0) as maxVer FROM content_versions WHERE entityType = ? AND entityId = ?')
    .get(params.entityType, params.entityId) as { maxVer: number };
  const nextVersion = Number(maxRow?.maxVer || 0) + 1;
  const id = genId('ver');
  const ts = nowIso();
  db.prepare(
    `INSERT INTO content_versions (
      id, entityType, entityId, versionNumber, title, subtitle, description, introHTML,
      sanitizedContentHTML, contentJSON, attachments, metadataSnapshot, status, changeSummary,
      createdBy, createdByEmail, createdAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    params.entityType,
    params.entityId,
    nextVersion,
    cleanString(params.title, 200),
    cleanString(params.subtitle || '', 240),
    cleanString(params.description || '', 1000),
    params.introHTML || '',
    params.sanitizedContentHTML || '',
    params.contentJSON || '{}',
    params.attachments || '[]',
    JSON.stringify(params.metadataSnapshot || {}),
    cleanString(params.status, 30) || 'draft',
    cleanString(params.changeSummary, 240),
    params.actorId,
    params.actorEmail,
    ts
  );
  return nextVersion;
}

function mapVideo(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    title: String(row.title),
    description: String(row.description || ''),
    courseId: String(row.courseId || ''),
    categoryId: String(row.categoryId || ''),
    videoUrl: String(row.videoUrl),
    storagePath: String(row.storagePath || ''),
    thumbnailUrl: String(row.thumbnailUrl || ''),
    duration: String(row.duration || '10:00'),
    tags: safeJsonParse<string[]>(row.tags, []),
    displayOrder: Number(row.displayOrder || 0),
    status: String(row.status || 'draft'),
    createdAt: String(row.createdAt || ''),
    updatedAt: String(row.updatedAt || ''),
  };
}

apiRouter.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'isosentinel-api',
    database: 'sqlite',
    timestamp: nowIso(),
  });
});

apiRouter.get('/csrf', (_req, res) => {
  res.json({ csrfToken: 'dev_preview_csrf' });
});

// ======================== ADMIN AUTH & ONE-TIME BOOTSTRAP ========================

function handleAdminLogin(req: express.Request, res: Response) {
  const email = cleanString(req.body?.email, 254).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!isValidEmail(email) || !password) {
    return res.status(400).json({ error: 'Administrator email address and password are required.' });
  }

  const userRow = db.prepare('SELECT * FROM users WHERE LOWER(email) = ?').get(email) as
    | Record<string, unknown>
    | undefined;

  if (!userRow || !verifyPassword(password, String(userRow.passwordHash || ''))) {
    return res.status(401).json({ error: 'Invalid administrator credentials.' });
  }

  if (userRow.accountStatus !== 'active') {
    return res.status(403).json({ error: 'This administrator account has been suspended.' });
  }

  const uid = String(userRow.uid);
  const adminRow = db.prepare("SELECT role FROM admins WHERE uid = ? AND status = 'active'").get(uid) as
    | { role: string }
    | undefined;

  if (!adminRow) {
    return res.status(403).json({ error: 'Administrator privileges are required to sign in.' });
  }

  const ts = nowIso();
  db.prepare('UPDATE users SET lastLoginAt = ?, updatedAt = ? WHERE uid = ?').run(ts, ts, uid);

  const updatedRow = db.prepare('SELECT * FROM users WHERE uid = ?').get(uid) as Record<string, unknown>;
  const token = createSessionToken(uid, String(userRow.email));
  setSessionCookie(req, res, token);

  writeAuditLog(uid, String(userRow.email), 'ADMIN_LOGIN', 'admin', uid, 'Administrator signed in.');

  return res.json({
    token,
    uid,
    email: String(userRow.email),
    name: String(userRow.fullName),
    role: adminRow.role,
    isAdmin: true,
    profile: mapUserProfile(updatedRow),
  });
}

apiRouter.post('/auth/login', rateLimit({ windowMs: 60000, max: 15, keyPrefix: 'login' }), handleAdminLogin);
apiRouter.post('/admin/login', rateLimit({ windowMs: 60000, max: 15, keyPrefix: 'login' }), handleAdminLogin);

apiRouter.post('/auth/logout', (req, res) => {
  clearSessionCookie(req, res);
  return res.json({ loggedOut: true });
});

apiRouter.get('/auth/session', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const row = db.prepare('SELECT * FROM users WHERE uid = ?').get(user.uid) as Record<string, unknown> | undefined;
  if (!row) return res.status(401).json({ error: 'Administrator session not found.' });
  return res.json({
    uid: user.uid,
    email: user.email,
    name: user.name,
    role: user.role,
    isAdmin: true,
    accountStatus: user.accountStatus,
    profile: mapUserProfile(row),
  });
});

apiRouter.post('/auth/change-password', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (newPassword.length < 8) {
    return res.status(400).json({ error: 'New password must be at least 8 characters long.' });
  }

  const row = db.prepare('SELECT passwordHash FROM users WHERE uid = ?').get(user.uid) as
    | { passwordHash: string }
    | undefined;
  if (!row || !verifyPassword(currentPassword, row.passwordHash)) {
    return res.status(401).json({ error: 'Current password is incorrect.' });
  }

  db.prepare('UPDATE users SET passwordHash = ?, updatedAt = ? WHERE uid = ?').run(
    hashPassword(newPassword),
    nowIso(),
    user.uid
  );
  writeAuditLog(user.uid, user.email, 'ADMIN_PASSWORD_CHANGED', 'admin', user.uid, 'Administrator changed password.');
  return res.json({ updated: true });
});

apiRouter.get('/admin/bootstrap/status', (_req, res) => {
  const setup = db.prepare('SELECT initialized, lockedAt FROM bootstrap_config WHERE id = ?').get('adminSetup') as
    | { initialized: number; lockedAt: string | null }
    | undefined;
  return res.json({
    initialized: Boolean(setup?.initialized),
    lockedAt: setup?.lockedAt || null,
    bootstrapSecretConfigured: Boolean(env.ADMIN_BOOTSTRAP_SECRET),
  });
});

apiRouter.post(
  '/admin/bootstrap',
  rateLimit({ windowMs: 60000, max: 5, keyPrefix: 'bootstrap' }),
  (req, res) => {
    const existingPrecheck = db
      .prepare('SELECT initialized FROM bootstrap_config WHERE id = ?')
      .get('adminSetup') as { initialized: number } | undefined;
    if (existingPrecheck?.initialized) {
      return res.status(409).json({ error: 'First administrator setup is already permanently locked.' });
    }

    if (!env.ADMIN_BOOTSTRAP_SECRET) {
      return res.status(403).json({
        error:
          'Web bootstrap is disabled because ADMIN_BOOTSTRAP_SECRET is not set. Configure ADMIN_BOOTSTRAP_SECRET or run `npm run admin:create` on the server.',
      });
    }

    const providedSecret = typeof req.body?.bootstrapSecret === 'string' ? req.body.bootstrapSecret.trim() : '';
    if (!timingSafeSecretMatch(providedSecret, env.ADMIN_BOOTSTRAP_SECRET)) {
      return res.status(403).json({ error: 'Invalid one-time administrator bootstrap secret.' });
    }

    const fullName = cleanString(req.body?.fullName, 120) || 'ISOSENTINEL Administrator';
    const email = cleanString(req.body?.email, 254).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'A valid administrator email address is required.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Administrator password must be at least 8 characters long.' });
    }

    const tx = db.transaction(() => {
      const existingSetup = db
        .prepare('SELECT initialized FROM bootstrap_config WHERE id = ?')
        .get('adminSetup') as { initialized: number } | undefined;
      if (existingSetup?.initialized) {
        return { conflict: true as const };
      }

      const ts = nowIso();
      const existingUser = db.prepare('SELECT * FROM users WHERE LOWER(email) = ?').get(email) as
        | Record<string, unknown>
        | undefined;

      let uid: string;
      if (existingUser) {
        if (!verifyPassword(password, String(existingUser.passwordHash || ''))) {
          return { badPassword: true as const };
        }
        uid = String(existingUser.uid);
        db.prepare(
          "UPDATE users SET fullName = ?, role = 'admin', accountStatus = 'active', updatedAt = ?, lastLoginAt = ? WHERE uid = ?"
        ).run(fullName, ts, ts, uid);
      } else {
        uid = genId('adm');
        db.prepare(
          `INSERT INTO users (uid, fullName, email, passwordHash, photoURL, role, accountStatus, bio, adminNotes, enrolledCourseIds, createdAt, updatedAt, lastLoginAt)
           VALUES (?, ?, ?, ?, '', 'admin', 'active', '', '', '[]', ?, ?, ?)`
        ).run(uid, fullName, email, hashPassword(password), ts, ts, ts);
      }

      db.prepare(
        `INSERT OR REPLACE INTO admins (uid, email, fullName, role, status, createdBy, createdAt, updatedAt)
         VALUES (?, ?, ?, 'admin', 'active', ?, ?, ?)`
      ).run(uid, email, fullName, uid, ts, ts);

      db.prepare(
        `INSERT OR REPLACE INTO bootstrap_config (id, initialized, firstAdminUid, firstAdminEmail, lockedAt)
         VALUES ('adminSetup', 1, ?, ?, ?)`
      ).run(uid, email, ts);

      writeAuditLog(
        uid,
        email,
        'ADMIN_BOOTSTRAP_COMPLETED',
        'admin',
        uid,
        'First administrator provisioned in SQLite and setup permanently locked.'
      );

      const profileRow = db.prepare('SELECT * FROM users WHERE uid = ?').get(uid) as Record<string, unknown>;
      return { conflict: false as const, badPassword: false as const, uid, profileRow };
    });

    const outcome = tx();
    if ('conflict' in outcome && outcome.conflict) {
      return res.status(409).json({ error: 'First administrator setup is already permanently locked.' });
    }
    if ('badPassword' in outcome && outcome.badPassword) {
      return res.status(401).json({ error: 'Email already exists with a different password.' });
    }

    const token = createSessionToken(outcome.uid, email);
    setSessionCookie(req, res, token);

    return res.status(201).json({
      initialized: true,
      token,
      uid: outcome.uid,
      email,
      name: fullName,
      role: 'admin',
      isAdmin: true,
      profile: mapUserProfile(outcome.profileRow),
    });
  }
);

// ======================== CATEGORIES ========================

apiRouter.get('/categories', optionalAuth, (req: AuthedRequest, res: Response) => {
  if (req.authUser?.isAdmin && req.query.scope === 'all') {
    const items = db.prepare('SELECT * FROM categories ORDER BY displayOrder ASC, createdAt DESC').all();
    return res.json(items);
  }
  const items = db.prepare("SELECT * FROM categories WHERE status = 'active' ORDER BY displayOrder ASC, createdAt DESC").all();
  return res.json(items);
});

apiRouter.post('/categories', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const name = cleanString(req.body?.name, 120);
  if (!name) return res.status(400).json({ error: 'Category name is required.' });

  const id = isValidId(req.body?.id) ? req.body.id : genId('cat');
  const slug = cleanString(req.body?.slug, 140) || slugifyServer(name);
  const ts = nowIso();
  const status = req.body?.status === 'inactive' ? 'inactive' : 'active';

  db.prepare(
    `INSERT INTO categories (id, name, slug, description, icon, imageUrl, color, displayOrder, status, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    name,
    slug,
    cleanString(req.body?.description, 1000),
    cleanString(req.body?.icon, 60) || 'Shield',
    cleanString(req.body?.imageUrl, 1000),
    cleanString(req.body?.color, 40) || 'cyber-cyan',
    Number(req.body?.displayOrder ?? 0) || 0,
    status,
    ts,
    ts
  );

  writeAuditLog(user.uid, user.email, 'CATEGORY_CREATED', 'category', id, `Created category "${name}"`);
  return res.status(201).json(db.prepare('SELECT * FROM categories WHERE id = ?').get(id));
});

apiRouter.patch('/categories/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid category ID.' });

  const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) return res.status(404).json({ error: 'Category not found.' });

  const next = {
    name: req.body?.name !== undefined ? cleanString(req.body.name, 120) : String(existing.name),
    slug: req.body?.slug !== undefined ? cleanString(req.body.slug, 140) : String(existing.slug),
    description: req.body?.description !== undefined ? cleanString(req.body.description, 1000) : String(existing.description),
    icon: req.body?.icon !== undefined ? cleanString(req.body.icon, 60) : String(existing.icon),
    imageUrl: req.body?.imageUrl !== undefined ? cleanString(req.body.imageUrl, 1000) : String(existing.imageUrl),
    color: req.body?.color !== undefined ? cleanString(req.body.color, 40) : String(existing.color),
    displayOrder: req.body?.displayOrder !== undefined ? Number(req.body.displayOrder) || 0 : Number(existing.displayOrder),
    status: req.body?.status === 'active' || req.body?.status === 'inactive' ? req.body.status : String(existing.status),
  };

  db.prepare(
    `UPDATE categories SET name = ?, slug = ?, description = ?, icon = ?, imageUrl = ?, color = ?, displayOrder = ?, status = ?, updatedAt = ?
     WHERE id = ?`
  ).run(next.name, next.slug, next.description, next.icon, next.imageUrl, next.color, next.displayOrder, next.status, nowIso(), id);

  writeAuditLog(user.uid, user.email, 'CATEGORY_UPDATED', 'category', id, 'Updated category');
  return res.json(db.prepare('SELECT * FROM categories WHERE id = ?').get(id));
});

apiRouter.delete('/categories/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid category ID.' });

  const courses = db.prepare("SELECT id, categoryIds, status FROM courses WHERE status != 'archived'").all() as Array<{
    id: string;
    categoryIds: string;
    status: string;
  }>;
  const linkedActive = courses.filter((c) => safeJsonParse<string[]>(c.categoryIds, []).includes(id));

  const reassignTo = cleanString(req.query.reassignTo || req.body?.reassignTo, 128);
  if (linkedActive.length > 0 && !reassignTo) {
    return res.status(409).json({
      error: `Category is assigned to ${linkedActive.length} course(s). Reassign them before deleting.`,
      linkedCourseCount: linkedActive.length,
    });
  }

  if (linkedActive.length > 0 && reassignTo && isValidId(reassignTo)) {
    const ts = nowIso();
    const updateCourseStmt = db.prepare('UPDATE courses SET categoryIds = ?, updatedAt = ? WHERE id = ?');
    for (const c of linkedActive) {
      const nextCats = Array.from(
        new Set(safeJsonParse<string[]>(c.categoryIds, []).filter((x) => x !== id).concat(reassignTo))
      );
      updateCourseStmt.run(JSON.stringify(nextCats), ts, c.id);
    }
  }

  db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  writeAuditLog(user.uid, user.email, 'CATEGORY_DELETED', 'category', id, 'Deleted category');
  return res.json({ deleted: true, id });
});

// ======================== COURSES ========================

apiRouter.get('/courses', optionalAuth, (req: AuthedRequest, res: Response) => {
  if (req.authUser?.isAdmin && req.query.scope === 'all') {
    const rows = db.prepare('SELECT * FROM courses ORDER BY displayOrder ASC, createdAt DESC').all() as Array<Record<string, unknown>>;
    return res.json(rows.map(mapCourse));
  }
  const rows = db
    .prepare("SELECT * FROM courses WHERE status = 'published' ORDER BY displayOrder ASC, createdAt DESC")
    .all() as Array<Record<string, unknown>>;
  return res.json(rows.map(mapCourse));
});

apiRouter.post('/courses', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const title = cleanString(req.body?.title, 160);
  if (!title) return res.status(400).json({ error: 'Course title is required.' });

  const id = isValidId(req.body?.id) ? req.body.id : genId('crs');
  const status = ['draft', 'published', 'archived'].includes(req.body?.status) ? req.body.status : 'draft';
  const difficulty = ['Beginner', 'Intermediate', 'Advanced', 'Expert'].includes(req.body?.difficulty)
    ? req.body.difficulty
    : 'Beginner';
  const ts = nowIso();

  db.prepare(
    `INSERT INTO courses (
      id, title, slug, shortDescription, description, categoryIds, thumbnailUrl, icon,
      difficulty, instructorId, instructorName, learningObjectives, prerequisites,
      estimatedDuration, language, displayOrder, seoTitle, seoDescription, status, publishedAt, createdAt, updatedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    title,
    cleanString(req.body?.slug, 180) || slugifyServer(title),
    cleanString(req.body?.shortDescription, 400),
    cleanString(req.body?.description, 8000),
    JSON.stringify(cleanStringArray(req.body?.categoryIds, 20, 128)),
    cleanString(req.body?.thumbnailUrl, 1000),
    cleanString(req.body?.icon, 60) || 'Shield',
    difficulty,
    user.uid,
    cleanString(req.body?.instructorName, 120) || user.name,
    JSON.stringify(cleanStringArray(req.body?.learningObjectives, 25, 300)),
    JSON.stringify(cleanStringArray(req.body?.prerequisites, 25, 300)),
    cleanString(req.body?.estimatedDuration, 80) || '4 Hours',
    cleanString(req.body?.language, 60) || 'English',
    Number(req.body?.displayOrder ?? 0) || 0,
    cleanString(req.body?.seoTitle, 160),
    cleanString(req.body?.seoDescription, 320),
    status,
    status === 'published' ? ts : null,
    ts,
    ts
  );

  writeAuditLog(user.uid, user.email, 'COURSE_CREATED', 'course', id, `Created course "${title}" (${status})`);
  const created = db.prepare('SELECT * FROM courses WHERE id = ?').get(id) as Record<string, unknown>;
  return res.status(201).json(mapCourse(created));
});

apiRouter.patch('/courses/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid course ID.' });

  const existing = db.prepare('SELECT * FROM courses WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) return res.status(404).json({ error: 'Course not found.' });

  const nextStatus = ['draft', 'published', 'archived'].includes(req.body?.status)
    ? req.body.status
    : String(existing.status);
  const ts = nowIso();
  const publishedAt =
    nextStatus === 'published' ? (existing.publishedAt ? String(existing.publishedAt) : ts) : existing.publishedAt;

  db.prepare(
    `UPDATE courses SET
      title = ?, slug = ?, shortDescription = ?, description = ?, categoryIds = ?, thumbnailUrl = ?,
      icon = ?, difficulty = ?, instructorName = ?, learningObjectives = ?, prerequisites = ?,
      estimatedDuration = ?, language = ?, displayOrder = ?, seoTitle = ?, seoDescription = ?,
      status = ?, publishedAt = ?, updatedAt = ?
     WHERE id = ?`
  ).run(
    req.body?.title !== undefined ? cleanString(req.body.title, 160) : String(existing.title),
    req.body?.slug !== undefined ? cleanString(req.body.slug, 180) : String(existing.slug),
    req.body?.shortDescription !== undefined
      ? cleanString(req.body.shortDescription, 400)
      : String(existing.shortDescription),
    req.body?.description !== undefined ? cleanString(req.body.description, 8000) : String(existing.description),
    req.body?.categoryIds !== undefined
      ? JSON.stringify(cleanStringArray(req.body.categoryIds, 20, 128))
      : String(existing.categoryIds),
    req.body?.thumbnailUrl !== undefined ? cleanString(req.body.thumbnailUrl, 1000) : String(existing.thumbnailUrl),
    req.body?.icon !== undefined ? cleanString(req.body.icon, 60) : String(existing.icon),
    ['Beginner', 'Intermediate', 'Advanced', 'Expert'].includes(req.body?.difficulty)
      ? req.body.difficulty
      : String(existing.difficulty),
    req.body?.instructorName !== undefined
      ? cleanString(req.body.instructorName, 120)
      : String(existing.instructorName),
    req.body?.learningObjectives !== undefined
      ? JSON.stringify(cleanStringArray(req.body.learningObjectives, 25, 300))
      : String(existing.learningObjectives),
    req.body?.prerequisites !== undefined
      ? JSON.stringify(cleanStringArray(req.body.prerequisites, 25, 300))
      : String(existing.prerequisites),
    req.body?.estimatedDuration !== undefined
      ? cleanString(req.body.estimatedDuration, 80)
      : String(existing.estimatedDuration),
    req.body?.language !== undefined ? cleanString(req.body.language, 60) : String(existing.language),
    req.body?.displayOrder !== undefined ? Number(req.body.displayOrder) || 0 : Number(existing.displayOrder),
    req.body?.seoTitle !== undefined ? cleanString(req.body.seoTitle, 160) : String(existing.seoTitle),
    req.body?.seoDescription !== undefined
      ? cleanString(req.body.seoDescription, 320)
      : String(existing.seoDescription),
    nextStatus,
    publishedAt || null,
    ts,
    id
  );

  writeAuditLog(user.uid, user.email, 'COURSE_UPDATED', 'course', id, 'Updated course');
  const updated = db.prepare('SELECT * FROM courses WHERE id = ?').get(id) as Record<string, unknown>;
  return res.json(mapCourse(updated));
});

apiRouter.delete('/courses/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid course ID.' });
  db.prepare('DELETE FROM courses WHERE id = ?').run(id);
  writeAuditLog(user.uid, user.email, 'COURSE_DELETED', 'course', id, 'Deleted course');
  return res.json({ deleted: true, id });
});

// ======================== LESSONS / TOPICS & SUBTOPICS ========================

apiRouter.get('/lessons', optionalAuth, (req: AuthedRequest, res: Response) => {
  const isAdminScope = Boolean(req.authUser?.isAdmin && req.query.scope === 'all');
  const rows = isAdminScope
    ? (db.prepare('SELECT * FROM lessons ORDER BY lessonOrder ASC, updatedAt DESC, createdAt DESC').all() as Array<
        Record<string, unknown>
      >)
    : (db
        .prepare("SELECT * FROM lessons WHERE status = 'published' ORDER BY lessonOrder ASC, publishedAt DESC, createdAt DESC")
        .all() as Array<Record<string, unknown>>);
  return res.json(rows.map((r) => mapLesson(r, { includeUnpublished: isAdminScope })));
});

apiRouter.get('/topics/search', optionalAuth, (req: AuthedRequest, res: Response) => {
  const isAdminScope = Boolean(req.authUser?.isAdmin && req.query.scope === 'all');
  const q = cleanString(req.query.q, 200).toLowerCase();
  const statusFilter = cleanString(req.query.status, 30).toLowerCase();
  const categoryId = cleanString(req.query.categoryId, 128);
  const difficulty = cleanString(req.query.difficulty, 40);
  const recentDays = Math.max(0, Number(req.query.recentDays || 0) || 0);
  const sort = cleanString(req.query.sort, 40) || 'updated_desc';
  const page = Math.max(1, Number(req.query.page || 1) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit || 12) || 12));

  const categoriesRows = db.prepare('SELECT id, name FROM categories').all() as Array<{ id: string; name: string }>;
  const categoryMap = new Map(categoriesRows.map((c) => [c.id, c.name]));

  const rows = isAdminScope
    ? (db.prepare('SELECT * FROM lessons').all() as Array<Record<string, unknown>>)
    : (db.prepare("SELECT * FROM lessons WHERE status = 'published'").all() as Array<Record<string, unknown>>);

  const cutoffIso = recentDays > 0 ? new Date(Date.now() - recentDays * 86400000).toISOString() : null;

  const enriched = rows
    .map((row) => {
      const lesson = mapLesson(row, { includeSubtopics: true, includeUnpublished: isAdminScope });
      const categoryName = categoryMap.get(lesson.categoryId) || '';
      return { lesson, categoryName };
    })
    .filter(({ lesson, categoryName }) => {
      if (isAdminScope && statusFilter && statusFilter !== 'all' && lesson.status !== statusFilter) {
        return false;
      }
      if (categoryId && categoryId !== 'all' && lesson.categoryId !== categoryId) {
        return false;
      }
      if (difficulty && difficulty !== 'all' && lesson.difficulty !== difficulty) {
        return false;
      }
      if (cutoffIso && (lesson.updatedAt || lesson.createdAt) < cutoffIso) {
        return false;
      }
      if (!q) return true;

      const subtext = (lesson.subtopics || [])
        .map((s) => `${s.title} ${s.description} ${stripHtmlTags(s.sanitizedContentHTML)}`)
        .join(' ')
        .toLowerCase();

      const haystack = [
        lesson.title,
        lesson.subtitle,
        lesson.description,
        categoryName,
        lesson.tags.join(' '),
        stripHtmlTags(lesson.introHTML),
        stripHtmlTags(lesson.sanitizedContentHTML),
        subtext,
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(q);
    });

  enriched.sort((a, b) => {
    const la = a.lesson;
    const lb = b.lesson;
    switch (sort) {
      case 'created_desc':
        return (lb.createdAt || '').localeCompare(la.createdAt || '');
      case 'published_desc':
        return (lb.publishedAt || '').localeCompare(la.publishedAt || '');
      case 'title_asc':
        return la.title.localeCompare(lb.title);
      case 'status':
        return la.status.localeCompare(lb.status) || (lb.updatedAt || '').localeCompare(la.updatedAt || '');
      case 'updated_desc':
      default:
        return (lb.updatedAt || '').localeCompare(la.updatedAt || '');
    }
  });

  const total = enriched.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);
  const offset = (safePage - 1) * limit;
  const items = enriched.slice(offset, offset + limit).map(({ lesson }) => lesson);

  return res.json({
    items,
    total,
    page: safePage,
    limit,
    totalPages,
  });
});

apiRouter.get('/lessons/:id', optionalAuth, (req: AuthedRequest, res: Response) => {
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid lesson identifier.' });

  const row = db.prepare('SELECT * FROM lessons WHERE id = ? OR slug = ? LIMIT 1').get(id, id) as
    | Record<string, unknown>
    | undefined;
  if (!row) {
    return res.status(404).json({ error: 'Lesson not found.' });
  }
  const isAdmin = Boolean(req.authUser?.isAdmin);
  if (row.status !== 'published' && !isAdmin) {
    return res.status(404).json({ error: 'Lesson not found.' });
  }
  return res.json(mapLesson(row, { includeSubtopics: true, includeUnpublished: isAdmin }));
});

apiRouter.post('/lessons', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const title = cleanString(req.body?.title, 200);
  const categoryId = cleanString(req.body?.categoryId, 128);
  if (!title || !categoryId) return res.status(400).json({ error: 'Lesson title and categoryId are required.' });

  const catExists = db.prepare('SELECT id FROM categories WHERE id = ?').get(categoryId);
  if (!catExists) return res.status(400).json({ error: 'Selected category does not exist.' });

  const requestedSlug = cleanString(req.body?.slug, 220);
  let finalSlug = '';
  if (requestedSlug) {
    const normalized = slugifyServer(requestedSlug);
    const conflict = db.prepare('SELECT id FROM lessons WHERE slug = ?').get(normalized);
    if (conflict) {
      return res.status(409).json({ error: `Slug "${normalized}" is already in use by another topic.` });
    }
    finalSlug = normalized;
  } else {
    finalSlug = ensureUniqueLessonSlug(title);
  }

  const coverImage = cleanString(req.body?.coverImage, 1200);
  if (coverImage && !isSafeHttpUrl(coverImage)) {
    return res.status(400).json({ error: 'Cover image must be a valid HTTP/HTTPS or uploaded URL.' });
  }

  const id = isValidId(req.body?.id) ? req.body.id : genId('lsn');
  const status = ['draft', 'published', 'unpublished'].includes(req.body?.status) ? req.body.status : 'draft';
  const difficulty = ['Beginner', 'Intermediate', 'Advanced', 'Expert'].includes(req.body?.difficulty)
    ? req.body.difficulty
    : 'Intermediate';
  const rawHtml = typeof req.body?.sanitizedContentHTML === 'string' ? req.body.sanitizedContentHTML : '';
  const rawIntro = typeof req.body?.introHTML === 'string' ? req.body.introHTML : '';
  const sanitizedHtml = sanitizeHtmlBasic(rawHtml);
  const sanitizedIntro = sanitizeHtmlBasic(rawIntro);
  const contentJsonStr = JSON.stringify(
    req.body?.contentJSON && typeof req.body.contentJSON === 'object' ? req.body.contentJSON : {}
  );
  const attachmentsStr = JSON.stringify(sanitizeAttachmentList(req.body?.attachments));
  const tagsArr = cleanStringArray(req.body?.tags, 20, 60);
  const relatedArr = cleanStringArray(req.body?.relatedLessonIds, 12, 128);
  const icon = cleanString(req.body?.icon, 60) || 'Terminal';
  const subtitle = cleanString(req.body?.subtitle, 240);
  const description = cleanString(req.body?.description, 1000);
  const seoDescription = cleanString(req.body?.seoDescription, 320);
  const estimatedDuration = cleanString(req.body?.estimatedDuration, 60) || '25 mins';
  const ts = nowIso();

  const createTx = db.transaction(() => {
    db.prepare(
      `INSERT INTO lessons (
        id, courseId, categoryId, title, subtitle, slug, description, introHTML, coverImage, difficulty, seoDescription, relatedLessonIds,
        contentJSON, sanitizedContentHTML, attachments, videoReferences, learningObjectives, lessonOrder,
        estimatedDuration, tags, icon, status, authorId, authorName, publishedAt, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      cleanString(req.body?.courseId, 128),
      categoryId,
      title,
      subtitle,
      finalSlug,
      description,
      sanitizedIntro,
      coverImage,
      difficulty,
      seoDescription,
      JSON.stringify(relatedArr),
      contentJsonStr,
      sanitizedHtml,
      attachmentsStr,
      JSON.stringify(cleanStringArray(req.body?.videoReferences, 20, 128)),
      JSON.stringify(cleanStringArray(req.body?.learningObjectives, 20, 300)),
      Number(req.body?.lessonOrder ?? 0) || 0,
      estimatedDuration,
      JSON.stringify(tagsArr),
      icon,
      status,
      user.uid,
      cleanString(req.body?.authorName, 120) || user.name,
      status === 'published' ? ts : null,
      ts,
      ts
    );

    if (req.body?.saveVersion !== false && !req.body?.isAutoSave) {
      recordContentVersion({
        entityType: 'lesson',
        entityId: id,
        title,
        subtitle,
        description,
        introHTML: sanitizedIntro,
        sanitizedContentHTML: sanitizedHtml,
        contentJSON: contentJsonStr,
        attachments: attachmentsStr,
        metadataSnapshot: { categoryId, slug: finalSlug, icon, coverImage, difficulty, estimatedDuration, tags: tagsArr, seoDescription },
        status,
        changeSummary: status === 'published' ? 'Initial published release' : 'Created topic draft',
        actorId: user.uid,
        actorEmail: user.email,
      });
    }
  });

  createTx();
  writeAuditLog(user.uid, user.email, 'LESSON_CREATED', 'lesson', id, `Created topic "${title}" (${status})`);
  const created = db.prepare('SELECT * FROM lessons WHERE id = ?').get(id) as Record<string, unknown>;
  return res.status(201).json(mapLesson(created, { includeSubtopics: true, includeUnpublished: true }));
});

apiRouter.patch('/lessons/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid lesson ID.' });

  const existing = db.prepare('SELECT * FROM lessons WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) return res.status(404).json({ error: 'Lesson not found.' });

  const nextCategoryId =
    req.body?.categoryId !== undefined ? cleanString(req.body.categoryId, 128) : String(existing.categoryId);
  if (req.body?.categoryId !== undefined) {
    const catExists = db.prepare('SELECT id FROM categories WHERE id = ?').get(nextCategoryId);
    if (!catExists) return res.status(400).json({ error: 'Selected category does not exist.' });
  }

  let nextSlug = String(existing.slug);
  if (req.body?.slug !== undefined) {
    const candidateSlug = slugifyServer(cleanString(req.body.slug, 220) || String(existing.title));
    const conflict = db.prepare('SELECT id FROM lessons WHERE slug = ? AND id != ?').get(candidateSlug, id);
    if (conflict) {
      return res.status(409).json({ error: `Slug "${candidateSlug}" is already in use by another topic.` });
    }
    nextSlug = candidateSlug;
  }

  let nextCoverImage = String(existing.coverImage || '');
  if (req.body?.coverImage !== undefined) {
    const candidate = cleanString(req.body.coverImage, 1200);
    if (candidate && !isSafeHttpUrl(candidate)) {
      return res.status(400).json({ error: 'Cover image must be a valid HTTP/HTTPS or uploaded URL.' });
    }
    nextCoverImage = candidate;
  }

  const nextStatus = ['draft', 'published', 'unpublished'].includes(req.body?.status)
    ? req.body.status
    : String(existing.status);
  const nextDifficulty = ['Beginner', 'Intermediate', 'Advanced', 'Expert'].includes(req.body?.difficulty)
    ? req.body.difficulty
    : String(existing.difficulty || 'Intermediate');
  const nextTitle = req.body?.title !== undefined ? cleanString(req.body.title, 200) || String(existing.title) : String(existing.title);
  const nextSubtitle = req.body?.subtitle !== undefined ? cleanString(req.body.subtitle, 240) : String(existing.subtitle);
  const nextDescription = req.body?.description !== undefined ? cleanString(req.body.description, 1000) : String(existing.description);
  const nextIntro = typeof req.body?.introHTML === 'string' ? sanitizeHtmlBasic(req.body.introHTML) : String(existing.introHTML || '');
  const nextHtml =
    typeof req.body?.sanitizedContentHTML === 'string'
      ? sanitizeHtmlBasic(req.body.sanitizedContentHTML)
      : String(existing.sanitizedContentHTML);
  const nextJson =
    req.body?.contentJSON && typeof req.body.contentJSON === 'object'
      ? JSON.stringify(req.body.contentJSON)
      : String(existing.contentJSON);
  const nextAttachments = Array.isArray(req.body?.attachments)
    ? JSON.stringify(sanitizeAttachmentList(req.body.attachments))
    : String(existing.attachments);
  const nextTags =
    req.body?.tags !== undefined ? JSON.stringify(cleanStringArray(req.body.tags, 20, 60)) : String(existing.tags);
  const nextRelated =
    req.body?.relatedLessonIds !== undefined
      ? JSON.stringify(cleanStringArray(req.body.relatedLessonIds, 12, 128).filter((rid) => rid !== id))
      : String(existing.relatedLessonIds || '[]');
  const nextSeoDescription =
    req.body?.seoDescription !== undefined ? cleanString(req.body.seoDescription, 320) : String(existing.seoDescription || '');
  const nextEstimatedDuration =
    req.body?.estimatedDuration !== undefined
      ? cleanString(req.body.estimatedDuration, 60)
      : String(existing.estimatedDuration);
  const nextIcon = req.body?.icon !== undefined ? cleanString(req.body.icon, 60) : String(existing.icon);

  const ts = nowIso();
  const publishedAt =
    nextStatus === 'published' ? ts : existing.publishedAt;

  const meaningfulDiff =
    nextTitle !== String(existing.title) ||
    nextHtml !== String(existing.sanitizedContentHTML) ||
    nextIntro !== String(existing.introHTML || '') ||
    nextStatus !== String(existing.status);

  const shouldRecordVersion =
    (req.body?.saveVersion === true || (!req.body?.isAutoSave && meaningfulDiff) || nextStatus === 'published');

  const updateTx = db.transaction(() => {
    db.prepare(
      `UPDATE lessons SET
        courseId = ?, categoryId = ?, title = ?, subtitle = ?, slug = ?, description = ?,
        introHTML = ?, coverImage = ?, difficulty = ?, seoDescription = ?, relatedLessonIds = ?,
        contentJSON = ?, sanitizedContentHTML = ?, attachments = ?, videoReferences = ?,
        learningObjectives = ?, lessonOrder = ?, estimatedDuration = ?, tags = ?, icon = ?,
        status = ?, publishedAt = ?, updatedAt = ?
       WHERE id = ?`
    ).run(
      req.body?.courseId !== undefined ? cleanString(req.body.courseId, 128) : String(existing.courseId),
      nextCategoryId,
      nextTitle,
      nextSubtitle,
      nextSlug,
      nextDescription,
      nextIntro,
      nextCoverImage,
      nextDifficulty,
      nextSeoDescription,
      nextRelated,
      nextJson,
      nextHtml,
      nextAttachments,
      req.body?.videoReferences !== undefined
        ? JSON.stringify(cleanStringArray(req.body.videoReferences, 20, 128))
        : String(existing.videoReferences),
      req.body?.learningObjectives !== undefined
        ? JSON.stringify(cleanStringArray(req.body.learningObjectives, 20, 300))
        : String(existing.learningObjectives),
      req.body?.lessonOrder !== undefined ? Number(req.body.lessonOrder) || 0 : Number(existing.lessonOrder),
      nextEstimatedDuration,
      nextTags,
      nextIcon,
      nextStatus,
      publishedAt || null,
      ts,
      id
    );

    if (shouldRecordVersion) {
      recordContentVersion({
        entityType: 'lesson',
        entityId: id,
        title: nextTitle,
        subtitle: nextSubtitle,
        description: nextDescription,
        introHTML: nextIntro,
        sanitizedContentHTML: nextHtml,
        contentJSON: nextJson,
        attachments: nextAttachments,
        metadataSnapshot: {
          categoryId: nextCategoryId,
          slug: nextSlug,
          icon: nextIcon,
          coverImage: nextCoverImage,
          difficulty: nextDifficulty,
          estimatedDuration: nextEstimatedDuration,
          seoDescription: nextSeoDescription,
        },
        status: nextStatus,
        changeSummary:
          cleanString(req.body?.changeSummary, 200) ||
          (nextStatus === 'published' && existing.status !== 'published'
            ? 'Published topic live'
            : nextStatus === 'unpublished'
            ? 'Unpublished topic'
            : 'Updated topic content'),
        actorId: user.uid,
        actorEmail: user.email,
      });
    }
  });

  updateTx();
  if (!req.body?.isAutoSave) {
    writeAuditLog(user.uid, user.email, 'LESSON_UPDATED', 'lesson', id, `Updated topic "${nextTitle}" (${nextStatus})`);
  }
  const updated = db.prepare('SELECT * FROM lessons WHERE id = ?').get(id) as Record<string, unknown>;
  return res.json(mapLesson(updated, { includeSubtopics: true, includeUnpublished: true }));
});

apiRouter.post('/lessons/:id/duplicate', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid lesson ID.' });

  const existing = db.prepare('SELECT * FROM lessons WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) return res.status(404).json({ error: 'Lesson not found.' });

  const newId = genId('lsn');
  const newTitle = `${String(existing.title)} (Copy)`.slice(0, 200);
  const newSlug = ensureUniqueLessonSlug(`${String(existing.slug)}-copy`);
  const ts = nowIso();

  const dupTx = db.transaction(() => {
    db.prepare(
      `INSERT INTO lessons (
        id, courseId, categoryId, title, subtitle, slug, description, introHTML, coverImage, difficulty, seoDescription, relatedLessonIds,
        contentJSON, sanitizedContentHTML, attachments, videoReferences, learningObjectives, lessonOrder,
        estimatedDuration, tags, icon, status, authorId, authorName, publishedAt, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, NULL, ?, ?)`
    ).run(
      newId,
      String(existing.courseId || ''),
      String(existing.categoryId),
      newTitle,
      String(existing.subtitle || ''),
      newSlug,
      String(existing.description || ''),
      String(existing.introHTML || ''),
      String(existing.coverImage || ''),
      String(existing.difficulty || 'Intermediate'),
      String(existing.seoDescription || ''),
      String(existing.relatedLessonIds || '[]'),
      String(existing.contentJSON || '{}'),
      String(existing.sanitizedContentHTML || ''),
      String(existing.attachments || '[]'),
      String(existing.videoReferences || '[]'),
      String(existing.learningObjectives || '[]'),
      Number(existing.lessonOrder || 0) + 1,
      String(existing.estimatedDuration || '25 mins'),
      String(existing.tags || '[]'),
      String(existing.icon || 'Terminal'),
      user.uid,
      user.name,
      ts,
      ts
    );

    const subs = db
      .prepare('SELECT * FROM subtopics WHERE lessonId = ? ORDER BY sortOrder ASC, createdAt ASC')
      .all(id) as Array<Record<string, unknown>>;
    const idMap = new Map<string, string>();
    for (const s of subs) {
      idMap.set(String(s.id), genId('sub'));
    }

    // Insert parents before children by iterating levels safely
    const inserted = new Set<string>();
    let remaining = [...subs];
    const insertSubStmt = db.prepare(
      `INSERT INTO subtopics (
        id, lessonId, parentSubtopicId, title, slug, description, contentJSON, sanitizedContentHTML,
        icon, attachments, sortOrder, status, publishedAt, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', NULL, ?, ?)`
    );

    while (remaining.length > 0) {
      const nextBatch = remaining.filter(
        (s) => !s.parentSubtopicId || inserted.has(String(s.parentSubtopicId))
      );
      const batch = nextBatch.length > 0 ? nextBatch : remaining;
      for (const s of batch) {
        const oldSubId = String(s.id);
        const mappedId = idMap.get(oldSubId)!;
        const oldParent = s.parentSubtopicId ? String(s.parentSubtopicId) : null;
        const mappedParent = oldParent ? idMap.get(oldParent) || null : null;
        insertSubStmt.run(
          mappedId,
          newId,
          mappedParent,
          String(s.title),
          String(s.slug),
          String(s.description || ''),
          String(s.contentJSON || '{}'),
          String(s.sanitizedContentHTML || ''),
          String(s.icon || 'FileText'),
          String(s.attachments || '[]'),
          Number(s.sortOrder || 0),
          ts,
          ts
        );
        inserted.add(oldSubId);
      }
      remaining = remaining.filter((s) => !inserted.has(String(s.id)));
      if (nextBatch.length === 0) break;
    }
  });

  dupTx();
  writeAuditLog(user.uid, user.email, 'LESSON_DUPLICATED', 'lesson', newId, `Duplicated topic "${existing.title}"`);
  const created = db.prepare('SELECT * FROM lessons WHERE id = ?').get(newId) as Record<string, unknown>;
  return res.status(201).json(mapLesson(created, { includeSubtopics: true, includeUnpublished: true }));
});

function pruneDeletedIdsFromStudentProgress(removedLessonIds: string[], removedAssessmentIds: string[] = []): number {
  const removedLessonSet = new Set(removedLessonIds);
  const removedQuizSet = new Set([...removedLessonIds, ...removedAssessmentIds]);
  if (removedLessonSet.size === 0 && removedQuizSet.size === 0) return 0;

  const rows = db
    .prepare('SELECT id, completedLessonIds, passedAssessmentIds FROM student_progress')
    .all() as Array<{ id: string; completedLessonIds: string; passedAssessmentIds: string }>;

  const updateStmt = db.prepare(
    'UPDATE student_progress SET completedLessonIds = ?, passedAssessmentIds = ?, updatedAt = ? WHERE id = ?'
  );
  const ts = nowIso();
  let updatedCount = 0;

  for (const row of rows) {
    const prevCompleted = safeJsonParse<string[]>(row.completedLessonIds, []);
    const prevPassed = safeJsonParse<string[]>(row.passedAssessmentIds, []);

    const nextCompleted = Array.from(new Set(prevCompleted.filter((cid) => typeof cid === 'string' && !removedLessonSet.has(cid))));
    const nextPassed = Array.from(new Set(prevPassed.filter((qid) => typeof qid === 'string' && !removedQuizSet.has(qid))));

    if (
      nextCompleted.length !== prevCompleted.length ||
      nextPassed.length !== prevPassed.length
    ) {
      updateStmt.run(JSON.stringify(nextCompleted), JSON.stringify(nextPassed), ts, row.id);
      updatedCount++;
    }
  }
  return updatedCount;
}

apiRouter.delete('/lessons/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid lesson ID.' });

  let cleanedProgressRows = 0;
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM subtopics WHERE lessonId = ?').run(id);
    db.prepare("DELETE FROM content_versions WHERE entityType = 'lesson' AND entityId = ?").run(id);

    // Clean any relatedLessonIds pointers referencing the deleted lesson
    const lessonRows = db.prepare('SELECT id, relatedLessonIds FROM lessons WHERE id != ?').all(id) as Array<{
      id: string;
      relatedLessonIds: string;
    }>;
    const updateRelatedStmt = db.prepare('UPDATE lessons SET relatedLessonIds = ? WHERE id = ?');
    for (const row of lessonRows) {
      const rel = safeJsonParse<string[]>(row.relatedLessonIds, []);
      if (rel.includes(id)) {
        updateRelatedStmt.run(JSON.stringify(rel.filter((rid) => rid !== id)), row.id);
      }
    }

    cleanedProgressRows = pruneDeletedIdsFromStudentProgress([id]);
    db.prepare('DELETE FROM lessons WHERE id = ?').run(id);
  });
  tx();
  writeAuditLog(
    user.uid,
    user.email,
    'LESSON_DELETED',
    'lesson',
    id,
    `Deleted topic, child subtopics, and cleaned ${cleanedProgressRows} progress record(s)`
  );
  return res.json({ deleted: true, id, cleanedProgressRows });
});

// ======================== SUBTOPICS (RELATIONAL & NESTED) ========================

apiRouter.get('/lessons/:lessonId/subtopics', optionalAuth, (req: AuthedRequest, res: Response) => {
  const { lessonId } = req.params;
  if (!isValidId(lessonId)) return res.status(400).json({ error: 'Invalid topic ID.' });
  const lesson = db.prepare('SELECT id, status FROM lessons WHERE id = ?').get(lessonId) as
    | { id: string; status: string }
    | undefined;
  const isAdmin = Boolean(req.authUser?.isAdmin);
  if (!lesson || (lesson.status !== 'published' && !isAdmin)) {
    return res.status(404).json({ error: 'Topic not found.' });
  }
  return res.json(getLessonSubtopicsFiltered(lessonId, isAdmin));
});

apiRouter.post('/lessons/:lessonId/subtopics', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { lessonId } = req.params;
  if (!isValidId(lessonId)) return res.status(400).json({ error: 'Invalid topic ID.' });

  const parentTopic = db.prepare('SELECT id, title FROM lessons WHERE id = ?').get(lessonId) as
    | { id: string; title: string }
    | undefined;
  if (!parentTopic) return res.status(404).json({ error: 'Parent topic not found.' });

  const title = cleanString(req.body?.title, 200);
  if (!title) return res.status(400).json({ error: 'Subtopic title is required.' });

  let parentSubtopicId: string | null = null;
  if (req.body?.parentSubtopicId) {
    const candidateParent = cleanString(req.body.parentSubtopicId, 128);
    if (!isValidId(candidateParent)) return res.status(400).json({ error: 'Invalid parent subtopic ID.' });
    const parentSub = db
      .prepare('SELECT id FROM subtopics WHERE id = ? AND lessonId = ?')
      .get(candidateParent, lessonId);
    if (!parentSub) return res.status(400).json({ error: 'Parent subtopic does not belong to this topic.' });
    parentSubtopicId = candidateParent;
  }

  const id = isValidId(req.body?.id) ? req.body.id : genId('sub');
  const slug = ensureUniqueSubtopicSlug(lessonId, cleanString(req.body?.slug, 220) || title);
  const status = ['draft', 'published', 'unpublished'].includes(req.body?.status) ? req.body.status : 'draft';
  const description = cleanString(req.body?.description, 1000);
  const icon = cleanString(req.body?.icon, 60) || 'FileText';
  const sanitizedHtml = sanitizeHtmlBasic(typeof req.body?.sanitizedContentHTML === 'string' ? req.body.sanitizedContentHTML : '');
  const contentJsonStr = JSON.stringify(
    req.body?.contentJSON && typeof req.body.contentJSON === 'object' ? req.body.contentJSON : {}
  );
  const attachmentsStr = JSON.stringify(sanitizeAttachmentList(req.body?.attachments));
  const maxOrderRow = db
    .prepare('SELECT COALESCE(MAX(sortOrder), -1) as maxOrder FROM subtopics WHERE lessonId = ?')
    .get(lessonId) as { maxOrder: number };
  const sortOrder =
    req.body?.sortOrder !== undefined ? Number(req.body.sortOrder) || 0 : Number(maxOrderRow?.maxOrder ?? -1) + 1;
  const ts = nowIso();

  const tx = db.transaction(() => {
    db.prepare(
      `INSERT INTO subtopics (
        id, lessonId, parentSubtopicId, title, slug, description, contentJSON, sanitizedContentHTML,
        icon, attachments, sortOrder, status, publishedAt, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      lessonId,
      parentSubtopicId,
      title,
      slug,
      description,
      contentJsonStr,
      sanitizedHtml,
      icon,
      attachmentsStr,
      sortOrder,
      status,
      status === 'published' ? ts : null,
      ts,
      ts
    );

    db.prepare('UPDATE lessons SET updatedAt = ? WHERE id = ?').run(ts, lessonId);

    recordContentVersion({
      entityType: 'subtopic',
      entityId: id,
      title,
      description,
      sanitizedContentHTML: sanitizedHtml,
      contentJSON: contentJsonStr,
      attachments: attachmentsStr,
      metadataSnapshot: { lessonId, parentSubtopicId, slug, icon, sortOrder },
      status,
      changeSummary: 'Created subtopic',
      actorId: user.uid,
      actorEmail: user.email,
    });
  });

  tx();
  writeAuditLog(user.uid, user.email, 'SUBTOPIC_CREATED', 'subtopic', id, `Created subtopic "${title}" in "${parentTopic.title}"`);
  const created = db.prepare('SELECT * FROM subtopics WHERE id = ?').get(id) as Record<string, unknown>;
  return res.status(201).json(mapSubtopic(created));
});

apiRouter.patch('/subtopics/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid subtopic ID.' });

  const existing = db.prepare('SELECT * FROM subtopics WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) return res.status(404).json({ error: 'Subtopic not found.' });

  const lessonId = String(existing.lessonId);
  let nextParentId: string | null = existing.parentSubtopicId ? String(existing.parentSubtopicId) : null;
  if (req.body?.parentSubtopicId !== undefined) {
    if (!req.body.parentSubtopicId) {
      nextParentId = null;
    } else {
      const candidate = cleanString(req.body.parentSubtopicId, 128);
      if (candidate === id) {
        return res.status(400).json({ error: 'A subtopic cannot be its own parent.' });
      }
      const allSubs = db
        .prepare('SELECT id, parentSubtopicId FROM subtopics WHERE lessonId = ?')
        .all(lessonId) as Array<{ id: string; parentSubtopicId: string | null }>;
      // Prevent cycle by walking up candidate's ancestors
      let cursor: string | null = candidate;
      const visited = new Set<string>();
      while (cursor) {
        if (cursor === id || visited.has(cursor)) {
          return res.status(400).json({ error: 'Circular subtopic nesting is not allowed.' });
        }
        visited.add(cursor);
        const found = allSubs.find((s) => s.id === cursor);
        if (!found) {
          return res.status(400).json({ error: 'Target parent subtopic not found in this topic.' });
        }
        cursor = found.parentSubtopicId;
      }
      nextParentId = candidate;
    }
  }

  const nextTitle =
    req.body?.title !== undefined ? cleanString(req.body.title, 200) || String(existing.title) : String(existing.title);
  const nextSlug =
    req.body?.slug !== undefined
      ? ensureUniqueSubtopicSlug(lessonId, cleanString(req.body.slug, 220) || nextTitle, id)
      : String(existing.slug);
  const nextDescription =
    req.body?.description !== undefined ? cleanString(req.body.description, 1000) : String(existing.description);
  const nextIcon = req.body?.icon !== undefined ? cleanString(req.body.icon, 60) : String(existing.icon);
  const nextHtml =
    typeof req.body?.sanitizedContentHTML === 'string'
      ? sanitizeHtmlBasic(req.body.sanitizedContentHTML)
      : String(existing.sanitizedContentHTML);
  const nextJson =
    req.body?.contentJSON && typeof req.body.contentJSON === 'object'
      ? JSON.stringify(req.body.contentJSON)
      : String(existing.contentJSON);
  const nextAttachments = Array.isArray(req.body?.attachments)
    ? JSON.stringify(sanitizeAttachmentList(req.body.attachments))
    : String(existing.attachments);
  const nextSortOrder = req.body?.sortOrder !== undefined ? Number(req.body.sortOrder) || 0 : Number(existing.sortOrder);
  const nextStatus = ['draft', 'published', 'unpublished'].includes(req.body?.status)
    ? req.body.status
    : String(existing.status);
  const ts = nowIso();
  const publishedAt = nextStatus === 'published' ? ts : existing.publishedAt;

  const meaningfulDiff =
    nextTitle !== String(existing.title) ||
    nextHtml !== String(existing.sanitizedContentHTML) ||
    nextStatus !== String(existing.status);
  const shouldRecordVersion =
    req.body?.saveVersion === true || (!req.body?.isAutoSave && meaningfulDiff) || nextStatus === 'published';

  const tx = db.transaction(() => {
    db.prepare(
      `UPDATE subtopics SET
        parentSubtopicId = ?, title = ?, slug = ?, description = ?, contentJSON = ?, sanitizedContentHTML = ?,
        icon = ?, attachments = ?, sortOrder = ?, status = ?, publishedAt = ?, updatedAt = ?
       WHERE id = ?`
    ).run(
      nextParentId,
      nextTitle,
      nextSlug,
      nextDescription,
      nextJson,
      nextHtml,
      nextIcon,
      nextAttachments,
      nextSortOrder,
      nextStatus,
      publishedAt || null,
      ts,
      id
    );

    db.prepare('UPDATE lessons SET updatedAt = ? WHERE id = ?').run(ts, lessonId);

    if (shouldRecordVersion) {
      recordContentVersion({
        entityType: 'subtopic',
        entityId: id,
        title: nextTitle,
        description: nextDescription,
        sanitizedContentHTML: nextHtml,
        contentJSON: nextJson,
        attachments: nextAttachments,
        metadataSnapshot: { lessonId, parentSubtopicId: nextParentId, slug: nextSlug, icon: nextIcon, sortOrder: nextSortOrder },
        status: nextStatus,
        changeSummary:
          cleanString(req.body?.changeSummary, 200) ||
          (nextStatus === 'published' && existing.status !== 'published' ? 'Published subtopic' : 'Updated subtopic'),
        actorId: user.uid,
        actorEmail: user.email,
      });
    }
  });

  tx();
  if (!req.body?.isAutoSave) {
    writeAuditLog(user.uid, user.email, 'SUBTOPIC_UPDATED', 'subtopic', id, `Updated subtopic "${nextTitle}" (${nextStatus})`);
  }
  const updated = db.prepare('SELECT * FROM subtopics WHERE id = ?').get(id) as Record<string, unknown>;
  return res.json(mapSubtopic(updated));
});

apiRouter.post('/subtopics/:id/move', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid subtopic ID.' });

  const existing = db.prepare('SELECT * FROM subtopics WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) return res.status(404).json({ error: 'Subtopic not found.' });

  const targetLessonId = cleanString(req.body?.targetLessonId, 128);
  if (!isValidId(targetLessonId)) return res.status(400).json({ error: 'Valid targetLessonId is required.' });
  const targetLesson = db.prepare('SELECT id, title FROM lessons WHERE id = ?').get(targetLessonId) as
    | { id: string; title: string }
    | undefined;
  if (!targetLesson) return res.status(404).json({ error: 'Target topic not found.' });

  const sourceLessonId = String(existing.lessonId);
  const targetParentSubtopicId = req.body?.targetParentSubtopicId
    ? cleanString(req.body.targetParentSubtopicId, 128)
    : null;

  if (targetParentSubtopicId) {
    const targetParent = db
      .prepare('SELECT id FROM subtopics WHERE id = ? AND lessonId = ?')
      .get(targetParentSubtopicId, targetLessonId);
    if (!targetParent) return res.status(400).json({ error: 'Target parent subtopic not found in target topic.' });
  }

  // Collect moved subtopic + all nested descendants
  const allInSource = db
    .prepare('SELECT id, parentSubtopicId FROM subtopics WHERE lessonId = ?')
    .all(sourceLessonId) as Array<{ id: string; parentSubtopicId: string | null }>;
  const movingIds = new Set<string>([id]);
  let added = true;
  while (added) {
    added = false;
    for (const s of allInSource) {
      if (s.parentSubtopicId && movingIds.has(s.parentSubtopicId) && !movingIds.has(s.id)) {
        movingIds.add(s.id);
        added = true;
      }
    }
  }
  if (targetParentSubtopicId && movingIds.has(targetParentSubtopicId)) {
    return res.status(400).json({ error: 'Cannot move a subtopic under itself or its own descendant.' });
  }

  const ts = nowIso();
  const moveTx = db.transaction(() => {
    const newSlug = ensureUniqueSubtopicSlug(targetLessonId, String(existing.slug), id);
    db.prepare('UPDATE subtopics SET lessonId = ?, parentSubtopicId = ?, slug = ?, updatedAt = ? WHERE id = ?').run(
      targetLessonId,
      targetParentSubtopicId,
      newSlug,
      ts,
      id
    );
    const updateChild = db.prepare('UPDATE subtopics SET lessonId = ?, updatedAt = ? WHERE id = ?');
    for (const mid of movingIds) {
      if (mid !== id) updateChild.run(targetLessonId, ts, mid);
    }
    db.prepare('UPDATE lessons SET updatedAt = ? WHERE id = ?').run(ts, sourceLessonId);
    db.prepare('UPDATE lessons SET updatedAt = ? WHERE id = ?').run(ts, targetLessonId);
  });

  moveTx();
  writeAuditLog(
    user.uid,
    user.email,
    'SUBTOPIC_MOVED',
    'subtopic',
    id,
    `Moved "${existing.title}" to topic "${targetLesson.title}"`
  );
  const updated = db.prepare('SELECT * FROM subtopics WHERE id = ?').get(id) as Record<string, unknown>;
  return res.json(mapSubtopic(updated));
});

apiRouter.post('/subtopics/:id/duplicate', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid subtopic ID.' });

  const existing = db.prepare('SELECT * FROM subtopics WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) return res.status(404).json({ error: 'Subtopic not found.' });

  const lessonId = String(existing.lessonId);
  const newId = genId('sub');
  const newTitle = `${String(existing.title)} (Copy)`.slice(0, 200);
  const newSlug = ensureUniqueSubtopicSlug(lessonId, `${String(existing.slug)}-copy`);
  const ts = nowIso();

  const tx = db.transaction(() => {
    db.prepare(
      `INSERT INTO subtopics (
        id, lessonId, parentSubtopicId, title, slug, description, contentJSON, sanitizedContentHTML,
        icon, attachments, sortOrder, status, publishedAt, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', NULL, ?, ?)`
    ).run(
      newId,
      lessonId,
      existing.parentSubtopicId ? String(existing.parentSubtopicId) : null,
      newTitle,
      newSlug,
      String(existing.description || ''),
      String(existing.contentJSON || '{}'),
      String(existing.sanitizedContentHTML || ''),
      String(existing.icon || 'FileText'),
      String(existing.attachments || '[]'),
      Number(existing.sortOrder || 0) + 1,
      ts,
      ts
    );
    db.prepare('UPDATE lessons SET updatedAt = ? WHERE id = ?').run(ts, lessonId);
  });

  tx();
  writeAuditLog(user.uid, user.email, 'SUBTOPIC_DUPLICATED', 'subtopic', newId, `Duplicated subtopic "${existing.title}"`);
  const created = db.prepare('SELECT * FROM subtopics WHERE id = ?').get(newId) as Record<string, unknown>;
  return res.status(201).json(mapSubtopic(created));
});

apiRouter.post('/lessons/:lessonId/subtopics/reorder', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { lessonId } = req.params;
  if (!isValidId(lessonId)) return res.status(400).json({ error: 'Invalid topic ID.' });
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  if (items.length === 0) return res.status(400).json({ error: 'Reorder items array is required.' });

  const existingIds = new Set(
    (db.prepare('SELECT id FROM subtopics WHERE lessonId = ?').all(lessonId) as Array<{ id: string }>).map((r) => r.id)
  );
  const ts = nowIso();

  const tx = db.transaction(() => {
    const stmt = db.prepare('UPDATE subtopics SET parentSubtopicId = ?, sortOrder = ?, updatedAt = ? WHERE id = ? AND lessonId = ?');
    for (const raw of items) {
      if (!raw || typeof raw !== 'object') continue;
      const item = raw as { id?: unknown; parentSubtopicId?: unknown; sortOrder?: unknown };
      const sid = cleanString(item.id, 128);
      if (!existingIds.has(sid)) continue;
      const parentId = item.parentSubtopicId ? cleanString(item.parentSubtopicId, 128) : null;
      const safeParent = parentId && parentId !== sid && existingIds.has(parentId) ? parentId : null;
      stmt.run(safeParent, Number(item.sortOrder ?? 0) || 0, ts, sid, lessonId);
    }
    db.prepare('UPDATE lessons SET updatedAt = ? WHERE id = ?').run(ts, lessonId);
  });

  tx();
  writeAuditLog(user.uid, user.email, 'SUBTOPICS_REORDERED', 'lesson', lessonId, `Reordered ${items.length} outline section(s)`);
  return res.json(getLessonSubtopicsFiltered(lessonId, true));
});

apiRouter.delete('/subtopics/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid subtopic ID.' });

  const existing = db.prepare('SELECT id, lessonId, title FROM subtopics WHERE id = ?').get(id) as
    | { id: string; lessonId: string; title: string }
    | undefined;
  if (!existing) return res.status(404).json({ error: 'Subtopic not found.' });

  const ts = nowIso();
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM subtopics WHERE id = ?').run(id);
    db.prepare('UPDATE lessons SET updatedAt = ? WHERE id = ?').run(ts, existing.lessonId);
  });
  tx();
  writeAuditLog(user.uid, user.email, 'SUBTOPIC_DELETED', 'subtopic', id, `Deleted subtopic "${existing.title}"`);
  return res.json({ deleted: true, id });
});

// ======================== CONTENT VERSION HISTORY ========================

apiRouter.get('/versions/:entityType/:entityId', requireAdmin, (req: AuthedRequest, res: Response) => {
  const { entityType, entityId } = req.params;
  if (!['lesson', 'subtopic'].includes(entityType) || !isValidId(entityId)) {
    return res.status(400).json({ error: 'Invalid version entity parameters.' });
  }
  const rows = db
    .prepare('SELECT * FROM content_versions WHERE entityType = ? AND entityId = ? ORDER BY versionNumber DESC LIMIT 50')
    .all(entityType, entityId) as Array<Record<string, unknown>>;

  return res.json(
    rows.map((r) => ({
      id: String(r.id),
      entityType: String(r.entityType),
      entityId: String(r.entityId),
      versionNumber: Number(r.versionNumber),
      title: String(r.title),
      subtitle: String(r.subtitle || ''),
      description: String(r.description || ''),
      introHTML: String(r.introHTML || ''),
      sanitizedContentHTML: String(r.sanitizedContentHTML || ''),
      contentJSON: safeJsonParse<Record<string, unknown>>(r.contentJSON, {}),
      attachments: safeJsonParse<unknown[]>(r.attachments, []),
      metadataSnapshot: safeJsonParse<Record<string, unknown>>(r.metadataSnapshot, {}),
      status: String(r.status || 'draft'),
      changeSummary: String(r.changeSummary || ''),
      createdBy: String(r.createdBy || ''),
      createdByEmail: String(r.createdByEmail || ''),
      createdAt: String(r.createdAt || ''),
    }))
  );
});

apiRouter.post('/versions/:versionId/restore', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { versionId } = req.params;
  if (!isValidId(versionId)) return res.status(400).json({ error: 'Invalid version ID.' });

  const ver = db.prepare('SELECT * FROM content_versions WHERE id = ?').get(versionId) as
    | Record<string, unknown>
    | undefined;
  if (!ver) return res.status(404).json({ error: 'Version snapshot not found.' });

  const entityType = String(ver.entityType) as 'lesson' | 'subtopic';
  const entityId = String(ver.entityId);
  const ts = nowIso();

  if (entityType === 'lesson') {
    const existing = db.prepare('SELECT * FROM lessons WHERE id = ?').get(entityId) as
      | Record<string, unknown>
      | undefined;
    if (!existing) return res.status(404).json({ error: 'Target topic no longer exists.' });

    const snap = safeJsonParse<Record<string, unknown>>(ver.metadataSnapshot, {});
    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE lessons SET
          title = ?, subtitle = ?, description = ?, introHTML = ?, sanitizedContentHTML = ?, contentJSON = ?, attachments = ?,
          icon = COALESCE(?, icon), coverImage = COALESCE(?, coverImage), difficulty = COALESCE(?, difficulty),
          estimatedDuration = COALESCE(?, estimatedDuration), seoDescription = COALESCE(?, seoDescription),
          updatedAt = ?
         WHERE id = ?`
      ).run(
        String(ver.title),
        String(ver.subtitle || ''),
        String(ver.description || ''),
        String(ver.introHTML || ''),
        String(ver.sanitizedContentHTML || ''),
        String(ver.contentJSON || '{}'),
        String(ver.attachments || '[]'),
        typeof snap.icon === 'string' ? snap.icon : null,
        typeof snap.coverImage === 'string' ? snap.coverImage : null,
        typeof snap.difficulty === 'string' ? snap.difficulty : null,
        typeof snap.estimatedDuration === 'string' ? snap.estimatedDuration : null,
        typeof snap.seoDescription === 'string' ? snap.seoDescription : null,
        ts,
        entityId
      );

      recordContentVersion({
        entityType: 'lesson',
        entityId,
        title: String(ver.title),
        subtitle: String(ver.subtitle || ''),
        description: String(ver.description || ''),
        introHTML: String(ver.introHTML || ''),
        sanitizedContentHTML: String(ver.sanitizedContentHTML || ''),
        contentJSON: String(ver.contentJSON || '{}'),
        attachments: String(ver.attachments || '[]'),
        metadataSnapshot: snap,
        status: String(existing.status),
        changeSummary: `Restored from version #${ver.versionNumber}`,
        actorId: user.uid,
        actorEmail: user.email,
      });
    });
    tx();
    writeAuditLog(
      user.uid,
      user.email,
      'LESSON_VERSION_RESTORED',
      'lesson',
      entityId,
      `Restored "${ver.title}" from version #${ver.versionNumber}`
    );
    const updated = db.prepare('SELECT * FROM lessons WHERE id = ?').get(entityId) as Record<string, unknown>;
    return res.json({ restoredType: 'lesson', entity: mapLesson(updated, { includeSubtopics: true, includeUnpublished: true }) });
  }

  const existingSub = db.prepare('SELECT * FROM subtopics WHERE id = ?').get(entityId) as
    | Record<string, unknown>
    | undefined;
  if (!existingSub) return res.status(404).json({ error: 'Target subtopic no longer exists.' });

  const subSnap = safeJsonParse<Record<string, unknown>>(ver.metadataSnapshot, {});
  const tx = db.transaction(() => {
    db.prepare(
      `UPDATE subtopics SET
        title = ?, description = ?, sanitizedContentHTML = ?, contentJSON = ?, attachments = ?,
        icon = COALESCE(?, icon), updatedAt = ?
       WHERE id = ?`
    ).run(
      String(ver.title),
      String(ver.description || ''),
      String(ver.sanitizedContentHTML || ''),
      String(ver.contentJSON || '{}'),
      String(ver.attachments || '[]'),
      typeof subSnap.icon === 'string' ? subSnap.icon : null,
      ts,
      entityId
    );
    db.prepare('UPDATE lessons SET updatedAt = ? WHERE id = ?').run(ts, String(existingSub.lessonId));

    recordContentVersion({
      entityType: 'subtopic',
      entityId,
      title: String(ver.title),
      description: String(ver.description || ''),
      sanitizedContentHTML: String(ver.sanitizedContentHTML || ''),
      contentJSON: String(ver.contentJSON || '{}'),
      attachments: String(ver.attachments || '[]'),
      metadataSnapshot: subSnap,
      status: String(existingSub.status),
      changeSummary: `Restored from version #${ver.versionNumber}`,
      actorId: user.uid,
      actorEmail: user.email,
    });
  });
  tx();
  writeAuditLog(
    user.uid,
    user.email,
    'SUBTOPIC_VERSION_RESTORED',
    'subtopic',
    entityId,
    `Restored subtopic "${ver.title}" from version #${ver.versionNumber}`
  );
  const updatedSub = db.prepare('SELECT * FROM subtopics WHERE id = ?').get(entityId) as Record<string, unknown>;
  return res.json({ restoredType: 'subtopic', entity: mapSubtopic(updatedSub) });
});

// ======================== VIDEOS ========================

apiRouter.get('/videos', optionalAuth, (req: AuthedRequest, res: Response) => {
  if (req.authUser?.isAdmin && req.query.scope === 'all') {
    const rows = db.prepare('SELECT * FROM videos ORDER BY displayOrder ASC, createdAt DESC').all() as Array<Record<string, unknown>>;
    return res.json(rows.map(mapVideo));
  }
  const rows = db
    .prepare("SELECT * FROM videos WHERE status = 'published' ORDER BY displayOrder ASC, createdAt DESC")
    .all() as Array<Record<string, unknown>>;
  return res.json(rows.map(mapVideo));
});

apiRouter.post('/videos', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const title = cleanString(req.body?.title, 200);
  const videoUrl = cleanString(req.body?.videoUrl, 1500);
  if (!title || !videoUrl || !isSafeHttpUrl(videoUrl)) {
    return res.status(400).json({ error: 'Valid video title and HTTP/HTTPS/uploaded videoUrl are required.' });
  }

  const id = isValidId(req.body?.id) ? req.body.id : genId('vid');
  const status = req.body?.status === 'published' ? 'published' : 'draft';
  const ts = nowIso();

  db.prepare(
    `INSERT INTO videos (id, title, description, courseId, categoryId, videoUrl, storagePath, thumbnailUrl, duration, tags, displayOrder, status, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    title,
    cleanString(req.body?.description, 2000),
    cleanString(req.body?.courseId, 128),
    cleanString(req.body?.categoryId, 128),
    videoUrl,
    cleanString(req.body?.storagePath, 500),
    cleanString(req.body?.thumbnailUrl, 1500),
    cleanString(req.body?.duration, 40) || '10:00',
    JSON.stringify(cleanStringArray(req.body?.tags, 15, 60)),
    Number(req.body?.displayOrder ?? 0) || 0,
    status,
    ts,
    ts
  );

  writeAuditLog(user.uid, user.email, 'VIDEO_CREATED', 'video', id, `Created video "${title}"`);
  const created = db.prepare('SELECT * FROM videos WHERE id = ?').get(id) as Record<string, unknown>;
  return res.status(201).json(mapVideo(created));
});

apiRouter.patch('/videos/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid video ID.' });

  const existing = db.prepare('SELECT * FROM videos WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) return res.status(404).json({ error: 'Video not found.' });

  let nextVideoUrl = String(existing.videoUrl);
  if (req.body?.videoUrl !== undefined) {
    const candidate = cleanString(req.body.videoUrl, 1500);
    if (!isSafeHttpUrl(candidate)) return res.status(400).json({ error: 'Invalid videoUrl.' });
    nextVideoUrl = candidate;
  }

  db.prepare(
    `UPDATE videos SET
      title = ?, description = ?, courseId = ?, categoryId = ?, videoUrl = ?, storagePath = ?,
      thumbnailUrl = ?, duration = ?, tags = ?, displayOrder = ?, status = ?, updatedAt = ?
     WHERE id = ?`
  ).run(
    req.body?.title !== undefined ? cleanString(req.body.title, 200) : String(existing.title),
    req.body?.description !== undefined ? cleanString(req.body.description, 2000) : String(existing.description),
    req.body?.courseId !== undefined ? cleanString(req.body.courseId, 128) : String(existing.courseId),
    req.body?.categoryId !== undefined ? cleanString(req.body.categoryId, 128) : String(existing.categoryId),
    nextVideoUrl,
    req.body?.storagePath !== undefined ? cleanString(req.body.storagePath, 500) : String(existing.storagePath),
    req.body?.thumbnailUrl !== undefined ? cleanString(req.body.thumbnailUrl, 1500) : String(existing.thumbnailUrl),
    req.body?.duration !== undefined ? cleanString(req.body.duration, 40) : String(existing.duration),
    req.body?.tags !== undefined ? JSON.stringify(cleanStringArray(req.body.tags, 15, 60)) : String(existing.tags),
    req.body?.displayOrder !== undefined ? Number(req.body.displayOrder) || 0 : Number(existing.displayOrder),
    req.body?.status === 'draft' || req.body?.status === 'published' ? req.body.status : String(existing.status),
    nowIso(),
    id
  );

  writeAuditLog(user.uid, user.email, 'VIDEO_UPDATED', 'video', id, 'Updated video');
  const updated = db.prepare('SELECT * FROM videos WHERE id = ?').get(id) as Record<string, unknown>;
  return res.json(mapVideo(updated));
});

apiRouter.delete('/videos/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid video ID.' });
  db.prepare('DELETE FROM videos WHERE id = ?').run(id);
  writeAuditLog(user.uid, user.email, 'VIDEO_DELETED', 'video', id, 'Deleted video');
  return res.json({ deleted: true, id });
});

// ======================== ASSESSMENTS & SERVER-GRADED QUIZZES ========================

apiRouter.get('/assessments', optionalAuth, (req: AuthedRequest, res: Response) => {
  if (req.authUser?.isAdmin && req.query.scope === 'all') {
    return res.json(db.prepare('SELECT * FROM assessments ORDER BY createdAt DESC').all());
  }
  return res.json(db.prepare("SELECT * FROM assessments WHERE status = 'published' ORDER BY createdAt DESC").all());
});

apiRouter.get('/assessments/:id', optionalAuth, (req: AuthedRequest, res: Response) => {
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid assessment ID.' });

  const assessment = db.prepare('SELECT * FROM assessments WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!assessment || (assessment.status !== 'published' && !req.authUser?.isAdmin)) {
    return res.status(404).json({ error: 'Assessment not found.' });
  }

  const rows = req.authUser?.isAdmin
    ? (db.prepare('SELECT * FROM assessment_questions WHERE assessmentId = ? ORDER BY sortOrder ASC').all(id) as Array<
        Record<string, unknown>
      >)
    : (db
        .prepare(
          "SELECT id, assessmentId, question, questionType, options, points, difficulty, sortOrder, status FROM assessment_questions WHERE assessmentId = ? AND status = 'published' ORDER BY sortOrder ASC"
        )
        .all(id) as Array<Record<string, unknown>>);

  const questions = rows.map((q) => {
    const base = {
      id: String(q.id),
      assessmentId: String(q.assessmentId),
      question: String(q.question),
      questionType: String(q.questionType),
      options: safeJsonParse<string[]>(q.options, []),
      points: Number(q.points || 1),
      difficulty: String(q.difficulty || 'Intermediate'),
      order: Number(q.sortOrder || 0),
      status: String(q.status || 'published'),
    };
    if (req.authUser?.isAdmin) {
      return {
        ...base,
        correctAnswer: String(q.correctAnswer || ''),
        explanation: String(q.explanation || ''),
      };
    }
    return base;
  });

  return res.json({ assessment, questions });
});

apiRouter.post('/assessments', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const title = cleanString(req.body?.title, 200);
  if (!title) return res.status(400).json({ error: 'Assessment title is required.' });

  const id = isValidId(req.body?.id) ? req.body.id : genId('asm');
  const status = req.body?.status === 'published' ? 'published' : 'draft';
  const difficulty = ['Beginner', 'Intermediate', 'Advanced', 'Expert'].includes(req.body?.difficulty)
    ? req.body.difficulty
    : 'Intermediate';
  const duration = Math.max(1, Number(req.body?.duration ?? 20) || 20);
  const passingScore = Math.min(100, Math.max(1, Number(req.body?.passingScore ?? 70) || 70));
  const maximumAttempts = Math.max(1, Number(req.body?.maximumAttempts ?? 5) || 5);
  const ts = nowIso();

  const saveTx = db.transaction(() => {
    const existing = db.prepare('SELECT createdAt FROM assessments WHERE id = ?').get(id) as
      | { createdAt: string }
      | undefined;
    db.prepare(
      `INSERT OR REPLACE INTO assessments (id, title, description, courseId, lessonId, difficulty, duration, passingScore, maximumAttempts, status, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      title,
      cleanString(req.body?.description, 2000),
      cleanString(req.body?.courseId, 128),
      cleanString(req.body?.lessonId, 128),
      difficulty,
      duration,
      passingScore,
      maximumAttempts,
      status,
      existing?.createdAt || ts,
      ts
    );

    if (Array.isArray(req.body?.questions)) {
      db.prepare('DELETE FROM assessment_questions WHERE assessmentId = ?').run(id);
      const insertQ = db.prepare(
        `INSERT INTO assessment_questions (id, assessmentId, question, questionType, options, correctAnswer, explanation, points, difficulty, sortOrder, status, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (let idx = 0; idx < req.body.questions.length; idx++) {
        const q = req.body.questions[idx];
        const qId = isValidId(q?.id) ? q.id : genId('qst');
        const qText = cleanString(q?.question, 2000);
        if (!qText) continue;
        const qType = ['multiple_choice', 'true_false', 'multiple_select', 'short_answer'].includes(q?.questionType)
          ? q.questionType
          : 'multiple_choice';
        insertQ.run(
          qId,
          id,
          qText,
          qType,
          JSON.stringify(cleanStringArray(q?.options, 10, 400)),
          cleanString(String(q?.correctAnswer ?? ''), 1000),
          cleanString(q?.explanation, 2000),
          Math.max(1, Number(q?.points ?? 1) || 1),
          ['Beginner', 'Intermediate', 'Advanced', 'Expert'].includes(q?.difficulty) ? q.difficulty : difficulty,
          Number(q?.order ?? idx) || idx,
          status,
          ts,
          ts
        );
      }
    }
  });

  saveTx();
  writeAuditLog(user.uid, user.email, 'ASSESSMENT_SAVED', 'assessment', id, `Saved assessment "${title}"`);
  return res.status(201).json(db.prepare('SELECT * FROM assessments WHERE id = ?').get(id));
});

apiRouter.delete('/assessments/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid assessment ID.' });
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM assessment_questions WHERE assessmentId = ?').run(id);
    db.prepare('DELETE FROM assessments WHERE id = ?').run(id);
    pruneDeletedIdsFromStudentProgress([], [id]);
  });
  tx();
  writeAuditLog(user.uid, user.email, 'ASSESSMENT_DELETED', 'assessment', id, 'Deleted assessment');
  return res.json({ deleted: true, id });
});

apiRouter.post(
  '/assessments/:id/submit',
  rateLimit({ windowMs: 60000, max: 30, keyPrefix: 'submit_quiz' }),
  optionalAuth,
  (req: AuthedRequest, res: Response) => {
    const adminUser = req.authUser;
    const isAdmin = Boolean(adminUser?.isAdmin);
    const { id } = req.params;
    if (!isValidId(id)) return res.status(400).json({ error: 'Invalid assessment ID.' });

    const assessment = db.prepare('SELECT * FROM assessments WHERE id = ?').get(id) as
      | {
          id: string;
          title: string;
          courseId: string;
          lessonId: string;
          passingScore: number;
          maximumAttempts: number;
          status: string;
        }
      | undefined;

    if (!assessment || (assessment.status !== 'published' && !isAdmin)) {
      return res.status(404).json({ error: 'Assessment not found.' });
    }

    const visitorId = isValidId(req.body?.visitorId) ? String(req.body.visitorId) : 'public_visitor';
    const learnerId = adminUser?.uid || visitorId;

    const priorCountRow = db
      .prepare('SELECT COUNT(*) as cnt FROM assessment_attempts WHERE studentId = ? AND assessmentId = ?')
      .get(learnerId, id) as { cnt: number };
    const attemptNumber = (priorCountRow?.cnt || 0) + 1;

    const activeQuestions = db
      .prepare(
        isAdmin
          ? 'SELECT * FROM assessment_questions WHERE assessmentId = ? ORDER BY sortOrder ASC'
          : "SELECT * FROM assessment_questions WHERE assessmentId = ? AND status = 'published' ORDER BY sortOrder ASC"
      )
      .all(id) as Array<{
      id: string;
      question: string;
      questionType: string;
      correctAnswer: string;
      explanation: string;
      points: number;
    }>;

    if (activeQuestions.length === 0) {
      return res.status(400).json({ error: 'No gradable questions configured for this assessment.' });
    }

    const submittedAnswers = (req.body?.answers && typeof req.body.answers === 'object' ? req.body.answers : {}) as Record<
      string,
      string | string[]
    >;
    const timeTaken = Math.max(0, Number(req.body?.timeTaken ?? 0) || 0);

    let pointsEarnedTotal = 0;
    let pointsPossibleTotal = 0;
    const feedback: Array<Record<string, unknown>> = [];

    for (const q of activeQuestions) {
      const pts = Math.max(1, Number(q.points ?? 1) || 1);
      pointsPossibleTotal += pts;
      const expectedRaw = (q.correctAnswer || '').trim();
      const explanation = q.explanation || '';
      const submittedRaw = submittedAnswers[q.id];

      let isCorrect = false;
      if (q.questionType === 'multiple_select') {
        const expectedSet = expectedRaw
          .split('|')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean)
          .sort();
        const submittedArr = Array.isArray(submittedRaw)
          ? submittedRaw.map((s) => String(s).trim().toLowerCase()).sort()
          : String(submittedRaw || '')
              .split('|')
              .map((s) => s.trim().toLowerCase())
              .filter(Boolean)
              .sort();
        isCorrect = expectedSet.length > 0 && JSON.stringify(expectedSet) === JSON.stringify(submittedArr);
      } else if (q.questionType === 'short_answer') {
        const accepted = expectedRaw
          .split('|')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);
        const val = String(submittedRaw || '').trim().toLowerCase();
        isCorrect = accepted.includes(val);
      } else {
        isCorrect = String(submittedRaw ?? '').trim().toLowerCase() === expectedRaw.toLowerCase();
      }

      const earned = isCorrect ? pts : 0;
      pointsEarnedTotal += earned;
      feedback.push({
        questionId: q.id,
        question: q.question,
        correct: isCorrect,
        submittedAnswer: submittedRaw ?? '',
        correctAnswer: expectedRaw,
        explanation,
        pointsEarned: earned,
        pointsPossible: pts,
      });
    }

    const percentage = pointsPossibleTotal > 0 ? Math.round((pointsEarnedTotal / pointsPossibleTotal) * 100) : 0;
    const passed = percentage >= (assessment.passingScore || 70);
    const attemptId = genId('att');
    const ts = nowIso();

    let issuedCertificate: Record<string, unknown> | null = null;

    const commitTx = db.transaction(() => {
      db.prepare(
        `INSERT INTO assessment_attempts (id, studentId, assessmentId, assessmentTitle, submittedAnswers, score, percentage, passed, attemptNumber, timeTaken, submittedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        attemptId,
        learnerId,
        id,
        assessment.title,
        JSON.stringify(submittedAnswers),
        pointsEarnedTotal,
        percentage,
        passed ? 1 : 0,
        attemptNumber,
        timeTaken,
        ts
      );

      if (passed) {
        const studentName = cleanString(req.body?.studentName, 120) || adminUser?.name || 'Security Learner';
        const existingCert =
          learnerId !== 'public_visitor'
            ? (db
                .prepare(
                  "SELECT * FROM certificates WHERE studentId = ? AND assessmentId = ? AND studentName = ? AND verificationStatus != 'revoked' LIMIT 1"
                )
                .get(learnerId, id, studentName) as Record<string, unknown> | undefined)
            : undefined;

        if (existingCert) {
          issuedCertificate = existingCert;
        } else {
          const certificateId = `CERT-ISO-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
          db.prepare(
            `INSERT INTO certificates (id, certificateId, studentId, courseId, assessmentId, studentName, courseTitle, score, issueDate, verificationStatus)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'verified')`
          ).run(
            certificateId,
            certificateId,
            learnerId,
            assessment.courseId || '',
            id,
            studentName,
            assessment.title,
            percentage,
            ts
          );
          issuedCertificate = db.prepare('SELECT * FROM certificates WHERE certificateId = ?').get(certificateId) as Record<
            string,
            unknown
          >;
        }
      }
    });

    commitTx();

    return res.json({
      attemptId,
      score: pointsEarnedTotal,
      pointsPossible: pointsPossibleTotal,
      percentage,
      passed,
      passingScore: assessment.passingScore || 70,
      attemptNumber,
      feedback,
      certificate: issuedCertificate,
    });
  }
);

// ======================== STUDENTS & PROGRESS ========================

apiRouter.get('/students', requireAdmin, (_req: AuthedRequest, res: Response) => {
  const rows = db.prepare('SELECT * FROM users ORDER BY createdAt DESC').all() as Array<Record<string, unknown>>;
  return res.json(rows.map(mapUserProfile));
});

apiRouter.patch('/students/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid student ID.' });

  const existing = db.prepare('SELECT * FROM users WHERE uid = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) return res.status(404).json({ error: 'User not found.' });

  const accountStatus =
    req.body?.accountStatus === 'active' || req.body?.accountStatus === 'suspended'
      ? req.body.accountStatus
      : String(existing.accountStatus);
  const adminNotes = req.body?.adminNotes !== undefined ? cleanString(req.body.adminNotes, 1000) : String(existing.adminNotes);

  db.prepare('UPDATE users SET accountStatus = ?, adminNotes = ?, updatedAt = ? WHERE uid = ?').run(
    accountStatus,
    adminNotes,
    nowIso(),
    id
  );

  writeAuditLog(user.uid, user.email, 'STUDENT_UPDATED', 'user', id, `Account status set to ${accountStatus}`);
  const updated = db.prepare('SELECT * FROM users WHERE uid = ?').get(id) as Record<string, unknown>;
  return res.json(mapUserProfile(updated));
});

apiRouter.get('/progress', requireAdmin, (_req: AuthedRequest, res: Response) => {
  const validLessonIds = new Set(
    (db.prepare('SELECT id FROM lessons').all() as Array<{ id: string }>).map((l) => String(l.id))
  );
  const validAssessmentIds = new Set(
    (db.prepare('SELECT id FROM assessments').all() as Array<{ id: string }>).map((a) => String(a.id))
  );

  const reconcileTx = db.transaction(() => {
    const rows = db.prepare('SELECT * FROM student_progress ORDER BY updatedAt DESC').all() as Array<
      Record<string, unknown>
    >;
    const updateStmt = db.prepare(
      'UPDATE student_progress SET completedLessonIds = ?, passedAssessmentIds = ?, updatedAt = ? WHERE id = ?'
    );
    const ts = nowIso();

    return rows.map((r) => {
      const id = String(r.id);
      const rawCompleted = safeJsonParse<string[]>(r.completedLessonIds, []);
      const rawPassed = safeJsonParse<string[]>(r.passedAssessmentIds, []);

      const completedLessonIds = Array.from(
        new Set(rawCompleted.filter((lid) => typeof lid === 'string' && validLessonIds.has(lid)))
      );
      const passedAssessmentIds = Array.from(
        new Set(
          rawPassed.filter(
            (qid) => typeof qid === 'string' && (validAssessmentIds.has(qid) || validLessonIds.has(qid))
          )
        )
      );

      let updatedAt = String(r.updatedAt || '');
      if (completedLessonIds.length !== rawCompleted.length || passedAssessmentIds.length !== rawPassed.length) {
        updatedAt = ts;
        updateStmt.run(JSON.stringify(completedLessonIds), JSON.stringify(passedAssessmentIds), ts, id);
      }

      return {
        id,
        studentId: String(r.studentId),
        courseId: String(r.courseId || ''),
        completedLessonIds,
        passedAssessmentIds,
        lastAccessedAt: String(r.lastAccessedAt || ''),
        updatedAt,
      };
    });
  });

  return res.json(reconcileTx());
});

apiRouter.get('/attempts', requireAdmin, (_req: AuthedRequest, res: Response) => {
  const rows = db.prepare('SELECT * FROM assessment_attempts ORDER BY submittedAt DESC').all() as Array<
    Record<string, unknown>
  >;
  return res.json(
    rows.map((r) => ({
      id: String(r.id),
      studentId: String(r.studentId),
      assessmentId: String(r.assessmentId),
      assessmentTitle: String(r.assessmentTitle || ''),
      submittedAnswers: safeJsonParse<Record<string, string | string[]>>(r.submittedAnswers, {}),
      score: Number(r.score || 0),
      percentage: Number(r.percentage || 0),
      passed: Boolean(r.passed),
      attemptNumber: Number(r.attemptNumber || 1),
      timeTaken: Number(r.timeTaken || 0),
      submittedAt: String(r.submittedAt || ''),
    }))
  );
});

// ======================== CERTIFICATES ========================

apiRouter.get('/certificates', requireAdmin, (_req: AuthedRequest, res: Response) => {
  return res.json(db.prepare('SELECT * FROM certificates ORDER BY issueDate DESC').all());
});

apiRouter.patch('/certificates/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid certificate ID.' });

  const verificationStatus = req.body?.verificationStatus === 'revoked' ? 'revoked' : 'verified';
  const result = db
    .prepare('UPDATE certificates SET verificationStatus = ? WHERE certificateId = ? OR id = ?')
    .run(verificationStatus, id, id);
  if (result.changes === 0) return res.status(404).json({ error: 'Certificate not found.' });

  writeAuditLog(user.uid, user.email, 'CERTIFICATE_STATUS_CHANGED', 'certificate', id, `Status set to ${verificationStatus}`);
  return res.json(db.prepare('SELECT * FROM certificates WHERE certificateId = ? OR id = ?').get(id, id));
});

apiRouter.get('/certificates/verify/:certificateId', (req, res: Response) => {
  const { certificateId } = req.params;
  if (!isValidId(certificateId)) return res.status(400).json({ error: 'Invalid certificate identifier.' });

  const verification = db.prepare('SELECT * FROM certificates WHERE certificateId = ?').get(certificateId) as
    | {
        certificateId: string;
        studentName: string;
        courseTitle: string;
        score: number;
        issueDate: string;
        verificationStatus: string;
      }
    | undefined;

  if (!verification) {
    return res.status(404).json({ valid: false, error: 'Certificate not found in ISOSENTINEL registry.' });
  }

  return res.json({
    valid: verification.verificationStatus === 'verified',
    certificateId: verification.certificateId,
    studentName: verification.studentName,
    courseTitle: verification.courseTitle,
    score: verification.score,
    issueDate: verification.issueDate,
    verificationStatus: verification.verificationStatus,
  });
});

// ======================== LOCAL FILE UPLOADS & MEDIA ========================

apiRouter.get('/media', requireAdmin, (_req: AuthedRequest, res: Response) => {
  return res.json(db.prepare('SELECT * FROM media ORDER BY createdAt DESC').all());
});

apiRouter.post('/media/external', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const rawUrl = cleanString(req.body?.url || req.body?.downloadURL, 1500);
  if (!rawUrl || !isSafeHttpUrl(rawUrl)) {
    return res.status(400).json({ error: 'Please enter a valid HTTP or HTTPS media URL.' });
  }

  let title = cleanString(req.body?.originalName || req.body?.title, 180);
  if (!title) {
    try {
      const parsed = new URL(rawUrl);
      title = path.basename(parsed.pathname) || 'External Asset';
    } catch {
      title = 'External Asset';
    }
  }

  const kind = cleanString(req.body?.kind, 30);
  const folderInput = cleanString(req.body?.folder, 40);
  let mime = cleanString(req.body?.mimeType, 120);
  const lowerUrl = rawUrl.toLowerCase();

  if (!mime) {
    if (kind === 'image' || /\.(png|jpe?g|webp|gif)(\?|$)/.test(lowerUrl)) {
      mime = 'image/jpeg';
    } else if (
      kind === 'video' ||
      lowerUrl.includes('youtube.com') ||
      lowerUrl.includes('youtu.be') ||
      lowerUrl.includes('vimeo.com') ||
      /\.(mp4|webm|mov|ogg)(\?|$)/.test(lowerUrl)
    ) {
      mime = 'video/mp4';
    } else if (/\.pdf(\?|$)/.test(lowerUrl)) {
      mime = 'application/pdf';
    } else {
      mime = kind === 'document' ? 'application/pdf' : 'application/octet-stream';
    }
  }

  const folder = ['cms-media', 'lesson-docs', 'course-assets', 'videos'].includes(folderInput)
    ? folderInput
    : mime.startsWith('video/')
      ? 'videos'
      : mime.startsWith('image/')
        ? 'cms-media'
        : 'lesson-docs';

  const id = genId('med');
  const safeName = (title.replace(/[^a-zA-Z0-9._-]/g, '_') || 'external_link').slice(0, 120);
  const ts = nowIso();

  let externalProvider = 'External URL';
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    if (host.includes('drive.google.com') || host.includes('docs.google.com')) externalProvider = 'Google Drive';
    else if (host.includes('dropbox.com')) externalProvider = 'Dropbox';
    else if (host.includes('onedrive.live.com') || host.includes('1drv.ms')) externalProvider = 'OneDrive';
    else if (host.includes('youtube.com') || host.includes('youtu.be')) externalProvider = 'YouTube';
    else if (host.includes('vimeo.com')) externalProvider = 'Vimeo';
    else externalProvider = host;
  } catch {
    externalProvider = 'External URL';
  }

  db.prepare(
    `INSERT INTO media (id, fileName, originalName, storagePath, downloadURL, mimeType, size, folder, uploadedBy, createdAt)
     VALUES (?, ?, ?, '', ?, ?, 0, ?, ?, ?)`
  ).run(id, safeName, title, rawUrl, mime, folder, user.uid, ts);

  writeAuditLog(user.uid, user.email, 'MEDIA_EXTERNAL_ADDED', 'media', id, `Registered external ${folder} URL (${externalProvider})`);
  const saved = db.prepare('SELECT * FROM media WHERE id = ?').get(id) as Record<string, unknown>;
  return res.status(201).json({ ...saved, sourceType: 'external', externalProvider });
});

apiRouter.post(
  '/media/upload',
  requireAdmin,
  uploadMiddleware.single('file'),
  (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const file = req.file;
    if (!file) {
      return res.status(400).json({ error: 'No file uploaded.' });
    }

    const requestedFolder = cleanString(req.body?.folder, 40) || 'auto';
    const checked = classifyAndValidateUpload(file, requestedFolder);
    if (checked.error || !checked.resolvedFolder || !checked.canonicalMime) {
      return res.status(400).json({ error: checked.error || 'Unsupported file upload.' });
    }

    const folder = checked.resolvedFolder;
    const mime = checked.canonicalMime;

    const id = genId('med');
    const safeName = (path.basename(file.originalname) || 'file')
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 120);
    const relativePath = `${folder}/${id}_${safeName}`;
    const targetPath = resolveSafeUploadPath(relativePath);
    if (!targetPath) {
      return res.status(400).json({ error: 'Invalid target storage path.' });
    }

    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, file.buffer);

    const downloadURL = `/uploads/${relativePath}`;
    const ts = nowIso();

    db.prepare(
      `INSERT INTO media (id, fileName, originalName, storagePath, downloadURL, mimeType, size, folder, uploadedBy, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, safeName, file.originalname, relativePath, downloadURL, mime, file.size, folder, user.uid, ts);

    writeAuditLog(user.uid, user.email, 'MEDIA_UPLOADED', 'media', id, `Uploaded "${safeName}" to ${folder}`);
    return res.status(201).json(db.prepare('SELECT * FROM media WHERE id = ?').get(id));
  }
);

apiRouter.patch('/media/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid media ID.' });

  const item = db.prepare('SELECT * FROM media WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!item) return res.status(404).json({ error: 'Media item not found.' });

  const nextName = cleanString(req.body?.originalName, 160);
  if (!nextName) return res.status(400).json({ error: 'New display file name is required.' });

  db.prepare('UPDATE media SET originalName = ? WHERE id = ?').run(nextName, id);
  writeAuditLog(user.uid, user.email, 'MEDIA_RENAMED', 'media', id, `Renamed media asset to "${nextName}"`);
  return res.json(db.prepare('SELECT * FROM media WHERE id = ?').get(id));
});

apiRouter.post(
  '/media/:id/replace',
  requireAdmin,
  uploadMiddleware.single('file'),
  (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const { id } = req.params;
    if (!isValidId(id)) return res.status(400).json({ error: 'Invalid media ID.' });

    const existing = db.prepare('SELECT * FROM media WHERE id = ?').get(id) as
      | { id: string; folder: string; storagePath: string }
      | undefined;
    if (!existing) return res.status(404).json({ error: 'Media item not found.' });

    const file = req.file;
    if (!file) return res.status(400).json({ error: 'Replacement file is required.' });

    const requestedFolder = existing.folder || 'auto';
    const checked = classifyAndValidateUpload(file, requestedFolder);
    if (checked.error || !checked.resolvedFolder || !checked.canonicalMime) {
      return res.status(400).json({ error: checked.error || 'Invalid replacement file.' });
    }

    const folder = checked.resolvedFolder;
    const mime = checked.canonicalMime;

    const safeName = (path.basename(file.originalname) || 'file').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
    const relativePath = `${folder}/${id}_${safeName}`;
    const targetPath = resolveSafeUploadPath(relativePath);
    if (!targetPath) return res.status(400).json({ error: 'Invalid target storage path.' });

    const oldResolved = existing.storagePath ? resolveSafeUploadPath(existing.storagePath) : null;
    if (oldResolved && oldResolved !== targetPath && fs.existsSync(oldResolved)) {
      fs.unlinkSync(oldResolved);
    }

    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, file.buffer);
    const downloadURL = `/uploads/${relativePath}`;

    db.prepare(
      'UPDATE media SET fileName = ?, originalName = ?, storagePath = ?, downloadURL = ?, mimeType = ?, size = ? WHERE id = ?'
    ).run(safeName, file.originalname, relativePath, downloadURL, mime, file.size, id);

    writeAuditLog(user.uid, user.email, 'MEDIA_REPLACED', 'media', id, `Replaced media file with "${safeName}"`);
    return res.json(db.prepare('SELECT * FROM media WHERE id = ?').get(id));
  }
);

apiRouter.delete('/media/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid media ID.' });

  const item = db.prepare('SELECT * FROM media WHERE id = ?').get(id) as
    | { id: string; storagePath: string }
    | undefined;
  if (!item) return res.status(404).json({ error: 'Media item not found.' });

  if (item.storagePath) {
    const resolved = resolveSafeUploadPath(item.storagePath);
    if (resolved && fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
  }

  db.prepare('DELETE FROM media WHERE id = ?').run(id);
  writeAuditLog(user.uid, user.email, 'MEDIA_DELETED', 'media', id, 'Deleted uploaded file and metadata');
  return res.json({ deleted: true, id });
});

// ======================== CONTACT MESSAGES ========================

apiRouter.get('/contact', requireAdmin, (_req: AuthedRequest, res: Response) => {
  return res.json(db.prepare('SELECT * FROM contact_messages ORDER BY createdAt DESC').all());
});

apiRouter.post('/contact', rateLimit({ windowMs: 60000, max: 5, keyPrefix: 'contact' }), (req, res: Response) => {
  const name = cleanString(req.body?.name, 120);
  const email = cleanString(req.body?.email, 254);
  const subject = cleanString(req.body?.subject, 160) || 'General Inquiry';
  const message = cleanString(req.body?.message, 2000);

  if (!name || !isValidEmail(email) || message.length < 5) {
    return res.status(400).json({
      error: 'Please provide a valid name, email address, and message (at least 5 characters).',
    });
  }

  const id = genId('msg');
  db.prepare(
    `INSERT INTO contact_messages (id, name, email, subject, message, status, createdAt)
     VALUES (?, ?, ?, ?, ?, 'unread', ?)`
  ).run(id, name, email, subject, message, nowIso());

  return res.status(201).json({
    saved: true,
    id,
    message: 'Your inquiry has been stored securely in the ISOSENTINEL command queue.',
  });
});

apiRouter.patch('/contact/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid message ID.' });
  const status = ['unread', 'read', 'resolved'].includes(req.body?.status) ? req.body.status : null;
  if (!status) return res.status(400).json({ error: 'Invalid status.' });

  db.prepare('UPDATE contact_messages SET status = ? WHERE id = ?').run(status, id);
  return res.json({ updated: true, id, status });
});

apiRouter.delete('/contact/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid message ID.' });
  db.prepare('DELETE FROM contact_messages WHERE id = ?').run(id);
  return res.json({ deleted: true, id });
});

// ======================== NOTIFICATIONS, LOGS, SETTINGS, ADMINS, BACKUPS ========================

apiRouter.get('/notifications', requireAdmin, (_req: AuthedRequest, res: Response) => {
  const rows = db.prepare('SELECT * FROM notifications ORDER BY createdAt DESC').all() as Array<Record<string, unknown>>;
  return res.json(rows.map((r) => ({ ...r, read: Boolean(r.read) })));
});

apiRouter.post('/notifications', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const recipientId = cleanString(req.body?.recipientId, 128) || 'all';
  const title = cleanString(req.body?.title, 160);
  const message = cleanString(req.body?.message, 2000);
  const type = ['info', 'success', 'warning', 'security'].includes(req.body?.type) ? req.body.type : 'info';

  if (!title || !message) return res.status(400).json({ error: 'Title and message are required.' });

  const id = genId('ntf');
  db.prepare(
    `INSERT INTO notifications (id, recipientId, title, message, type, read, createdAt)
     VALUES (?, ?, ?, ?, ?, 0, ?)`
  ).run(id, recipientId, title, message, type, nowIso());

  writeAuditLog(user.uid, user.email, 'NOTIFICATION_SENT', 'notification', id, `Sent "${title}" to ${recipientId}`);
  const created = db.prepare('SELECT * FROM notifications WHERE id = ?').get(id) as Record<string, unknown>;
  return res.status(201).json({ ...created, read: Boolean(created.read) });
});

apiRouter.patch('/notifications/:id/read', requireAdmin, (req: AuthedRequest, res: Response) => {
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid notification ID.' });
  const existing = db.prepare('SELECT id FROM notifications WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Notification not found.' });
  db.prepare('UPDATE notifications SET read = 1 WHERE id = ?').run(id);
  return res.json({ read: true, id });
});

apiRouter.get('/logs', requireAdmin, (_req: AuthedRequest, res: Response) => {
  return res.json(db.prepare('SELECT * FROM activity_logs ORDER BY createdAt DESC LIMIT 500').all());
});

apiRouter.get('/settings/public', (_req, res: Response) => {
  return res.json(getSiteSettingsObj());
});

apiRouter.put('/settings/public', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const current = getSiteSettingsObj();
  const next = {
    platformName: cleanString(req.body?.platformName, 120) || current.platformName,
    tagline: cleanString(req.body?.tagline, 200) || current.tagline,
    heroHeading: cleanString(req.body?.heroHeading, 240) || current.heroHeading,
    heroSubheading: cleanString(req.body?.heroSubheading, 1000) || current.heroSubheading,
    contactEmail: cleanString(req.body?.contactEmail, 254) || current.contactEmail,
    contactWhatsApp: cleanString(req.body?.contactWhatsApp, 60) || current.contactWhatsApp,
    headquarters: cleanString(req.body?.headquarters, 160) || current.headquarters,
    marqueeText: cleanString(req.body?.marqueeText, 300) || current.marqueeText,
    maintenanceMode: Boolean(req.body?.maintenanceMode),
    allowStudentRegistration: req.body?.allowStudentRegistration !== false,
    defaultPassingScore: Math.min(100, Math.max(1, Number(req.body?.defaultPassingScore ?? current.defaultPassingScore) || 70)),
    certificateIssuerTitle: cleanString(req.body?.certificateIssuerTitle, 160) || current.certificateIssuerTitle,
  };
  const ts = nowIso();
  db.prepare('INSERT OR REPLACE INTO site_settings (id, data, updatedAt) VALUES (?, ?, ?)').run(
    'public',
    JSON.stringify(next),
    ts
  );
  writeAuditLog(user.uid, user.email, 'SETTINGS_UPDATED', 'settings', 'public', 'Updated academy platform settings.');
  return res.json({ ...next, updatedAt: ts });
});

apiRouter.get('/admins', requireAdmin, (_req: AuthedRequest, res: Response) => {
  return res.json(db.prepare('SELECT * FROM admins ORDER BY createdAt DESC').all());
});

apiRouter.post('/admins', requireAdmin, (req: AuthedRequest, res: Response) => {
  const actor = req.authUser!;
  const email = cleanString(req.body?.email, 254).toLowerCase();
  const fullName = cleanString(req.body?.fullName, 120);
  const role = ['admin', 'instructor', 'content_editor'].includes(req.body?.role) ? req.body.role : 'instructor';
  const status = req.body?.status === 'revoked' ? 'revoked' : 'active';
  const rawUid = cleanString(req.body?.uid, 128);
  const initialPassword = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!isValidEmail(email) || !fullName) {
    return res.status(400).json({ error: 'Valid email and full name are required.' });
  }

  let targetUser = (rawUid
    ? db.prepare('SELECT * FROM users WHERE uid = ?').get(rawUid)
    : db.prepare('SELECT * FROM users WHERE LOWER(email) = ?').get(email)) as Record<string, unknown> | undefined;

  const ts = nowIso();
  if (!targetUser) {
    if (initialPassword.length < 8) {
      return res.status(400).json({
        error: 'No existing account matches that email. Provide an initial password (8+ chars) to create the team account.',
      });
    }
    const newUid = rawUid && isValidId(rawUid) ? rawUid : genId('adm');
    db.prepare(
      `INSERT INTO users (uid, fullName, email, passwordHash, photoURL, role, accountStatus, bio, adminNotes, enrolledCourseIds, createdAt, updatedAt, lastLoginAt)
       VALUES (?, ?, ?, ?, '', ?, 'active', '', '', '[]', ?, ?, ?)`
    ).run(newUid, fullName, email, hashPassword(initialPassword), role, ts, ts, ts);
    targetUser = db.prepare('SELECT * FROM users WHERE uid = ?').get(newUid) as Record<string, unknown>;
  }

  const targetUid = String(targetUser.uid);
  db.prepare('UPDATE users SET role = ?, updatedAt = ? WHERE uid = ?').run(role, ts, targetUid);

  const existingAdmin = db.prepare('SELECT createdAt FROM admins WHERE uid = ?').get(targetUid) as
    | { createdAt: string }
    | undefined;
  db.prepare(
    `INSERT OR REPLACE INTO admins (uid, email, fullName, role, status, createdBy, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(targetUid, email, fullName, role, status, actor.uid, existingAdmin?.createdAt || ts, ts);

  writeAuditLog(actor.uid, actor.email, 'ADMIN_MEMBER_SAVED', 'admin', targetUid, `Updated admin role (${role}) for ${email}`);
  return res.status(201).json(db.prepare('SELECT * FROM admins WHERE uid = ?').get(targetUid));
});

apiRouter.delete('/admins/:uid', requireAdmin, (req: AuthedRequest, res: Response) => {
  const actor = req.authUser!;
  const { uid } = req.params;
  if (!isValidId(uid)) return res.status(400).json({ error: 'Invalid admin UID.' });
  if (uid === actor.uid) {
    return res.status(400).json({ error: 'You cannot revoke your own active administrator session.' });
  }

  db.prepare('DELETE FROM admins WHERE uid = ?').run(uid);
  db.prepare("UPDATE users SET role = 'revoked', accountStatus = 'suspended', updatedAt = ? WHERE uid = ?").run(
    nowIso(),
    uid
  );
  writeAuditLog(actor.uid, actor.email, 'ADMIN_MEMBER_REMOVED', 'admin', uid, 'Revoked admin access');
  return res.json({ deleted: true, uid });
});

apiRouter.get('/admin/backups', requireAdmin, (_req: AuthedRequest, res: Response) => {
  return res.json(listDatabaseBackups());
});

apiRouter.get('/admin/backups/export', requireAdmin, (req: AuthedRequest, res: Response) => {
  const actor = req.authUser!;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const fileName = `isosentinel-preview-backup-${stamp}.sql`;
  writeAuditLog(actor.uid, actor.email, 'BACKUP_EXPORTED', 'database', fileName, fileName);

  const tables = ['categories', 'courses', 'lessons', 'subtopics', 'videos', 'media', 'assessments', 'assessment_questions', 'site_settings'];
  const lines: string[] = [
    '-- ISOSENTINEL Database Export (Local Preview Harness)',
    `-- Exported: ${nowIso()}`,
    `-- Actor: ${actor.email}`,
    '',
  ];
  for (const tbl of tables) {
    const rows = db.prepare(`SELECT * FROM ${tbl}`).all() as Array<Record<string, unknown>>;
    lines.push(`-- Table: ${tbl} (${rows.length} rows)`);
    for (const row of rows) {
      const cols = Object.keys(row);
      const colList = cols.map((c) => `\`${c}\``).join(', ');
      const valList = cols
        .map((c) => {
          const v = row[c];
          if (v === null || v === undefined) return 'NULL';
          if (typeof v === 'number') return String(v);
          return `'${String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
        })
        .join(', ');
      lines.push(`INSERT IGNORE INTO \`${tbl}\` (${colList}) VALUES (${valList});`);
    }
    lines.push('');
  }

  res.setHeader('Content-Type', 'application/sql; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
  return res.send(lines.join('\n'));
});

apiRouter.post('/admin/backups', requireAdmin, async (req: AuthedRequest, res: Response) => {
  const actor = req.authUser!;
  try {
    const backup = await createDatabaseBackup('admin');
    writeAuditLog(actor.uid, actor.email, 'SQLITE_BACKUP_CREATED', 'database', backup.fileName, `Created backup (${backup.size} bytes)`);
    return res.status(201).json(backup);
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Database backup failed.' });
  }
});

// Keep DATA_DIR & UPLOADS_ROOT referenced cleanly
void DATA_DIR;
void UPLOADS_ROOT;
