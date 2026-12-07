import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { env } from '../config/env.js';

export const DB_PATH = env.SQLITE_DB_PATH;
export const DATA_DIR = path.dirname(DB_PATH);
export const UPLOADS_ROOT = env.UPLOAD_STORAGE_PATH;
export const BACKUPS_ROOT = env.BACKUP_STORAGE_PATH;

const UPLOAD_SUBFOLDERS = ['cms-media', 'lesson-docs', 'course-assets', 'videos'] as const;

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_ROOT, { recursive: true });
fs.mkdirSync(BACKUPS_ROOT, { recursive: true });
for (const sub of UPLOAD_SUBFOLDERS) {
  fs.mkdirSync(path.resolve(UPLOADS_ROOT, sub), { recursive: true });
}

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('synchronous = NORMAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');

export const DEFAULT_SITE_SETTINGS = {
  platformName: 'ISOSENTINEL',
  tagline: 'Cyber Security Academy',
  heroHeading: 'Master the Art of Cyber Security',
  heroSubheading:
    'Access premium learning resources, hands-on tutorials, and real-world scenarios. ISOSENTINEL is your gateway to becoming a professional security expert.',
  contactEmail: 'isosentinel@gmail.com',
  contactWhatsApp: '+255 626 425 950',
  headquarters: 'Arusha, Tanzania',
  marqueeText: 'Welcome To Cyber Security Platform • ISO-SENTINEL ACADEMY',
  maintenanceMode: false,
  allowStudentRegistration: false,
  defaultPassingScore: 70,
  certificateIssuerTitle: 'Director of Academy Intelligence',
};

interface Migration {
  id: string;
  version: number;
  description: string;
  up: () => void;
}

const MIGRATIONS: Migration[] = [
  {
    id: '001_initial_schema',
    version: 1,
    description: 'Initialize core SQLite tables for ISOSENTINEL LMS and private Admin CMS',
    up: () => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS users (
          uid TEXT PRIMARY KEY,
          fullName TEXT NOT NULL,
          email TEXT NOT NULL UNIQUE COLLATE NOCASE,
          passwordHash TEXT NOT NULL,
          photoURL TEXT NOT NULL DEFAULT '',
          role TEXT NOT NULL DEFAULT 'admin',
          accountStatus TEXT NOT NULL DEFAULT 'active',
          bio TEXT NOT NULL DEFAULT '',
          adminNotes TEXT NOT NULL DEFAULT '',
          enrolledCourseIds TEXT NOT NULL DEFAULT '[]',
          createdAt TEXT NOT NULL,
          updatedAt TEXT NOT NULL,
          lastLoginAt TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS admins (
          uid TEXT PRIMARY KEY,
          email TEXT NOT NULL,
          fullName TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'admin',
          status TEXT NOT NULL DEFAULT 'active',
          createdBy TEXT NOT NULL,
          createdAt TEXT NOT NULL,
          updatedAt TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS bootstrap_config (
          id TEXT PRIMARY KEY,
          initialized INTEGER NOT NULL DEFAULT 0,
          firstAdminUid TEXT,
          firstAdminEmail TEXT,
          lockedAt TEXT
        );

        CREATE TABLE IF NOT EXISTS categories (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          slug TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          icon TEXT NOT NULL DEFAULT 'Shield',
          imageUrl TEXT NOT NULL DEFAULT '',
          color TEXT NOT NULL DEFAULT 'cyber-cyan',
          displayOrder INTEGER NOT NULL DEFAULT 0,
          status TEXT NOT NULL DEFAULT 'active',
          createdAt TEXT NOT NULL,
          updatedAt TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS courses (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          slug TEXT NOT NULL,
          shortDescription TEXT NOT NULL DEFAULT '',
          description TEXT NOT NULL DEFAULT '',
          categoryIds TEXT NOT NULL DEFAULT '[]',
          thumbnailUrl TEXT NOT NULL DEFAULT '',
          icon TEXT NOT NULL DEFAULT 'Shield',
          difficulty TEXT NOT NULL DEFAULT 'Beginner',
          instructorId TEXT NOT NULL DEFAULT '',
          instructorName TEXT NOT NULL DEFAULT '',
          learningObjectives TEXT NOT NULL DEFAULT '[]',
          prerequisites TEXT NOT NULL DEFAULT '[]',
          estimatedDuration TEXT NOT NULL DEFAULT '4 Hours',
          language TEXT NOT NULL DEFAULT 'English',
          displayOrder INTEGER NOT NULL DEFAULT 0,
          seoTitle TEXT NOT NULL DEFAULT '',
          seoDescription TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'draft',
          publishedAt TEXT,
          createdAt TEXT NOT NULL,
          updatedAt TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS lessons (
          id TEXT PRIMARY KEY,
          courseId TEXT NOT NULL DEFAULT '',
          categoryId TEXT NOT NULL,
          title TEXT NOT NULL,
          subtitle TEXT NOT NULL DEFAULT '',
          slug TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          contentJSON TEXT NOT NULL DEFAULT '{}',
          sanitizedContentHTML TEXT NOT NULL DEFAULT '',
          attachments TEXT NOT NULL DEFAULT '[]',
          videoReferences TEXT NOT NULL DEFAULT '[]',
          learningObjectives TEXT NOT NULL DEFAULT '[]',
          lessonOrder INTEGER NOT NULL DEFAULT 0,
          estimatedDuration TEXT NOT NULL DEFAULT '25 mins',
          tags TEXT NOT NULL DEFAULT '[]',
          icon TEXT NOT NULL DEFAULT 'Terminal',
          status TEXT NOT NULL DEFAULT 'draft',
          authorId TEXT NOT NULL DEFAULT '',
          authorName TEXT NOT NULL DEFAULT '',
          publishedAt TEXT,
          createdAt TEXT NOT NULL,
          updatedAt TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS videos (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          courseId TEXT NOT NULL DEFAULT '',
          categoryId TEXT NOT NULL DEFAULT '',
          videoUrl TEXT NOT NULL,
          storagePath TEXT NOT NULL DEFAULT '',
          thumbnailUrl TEXT NOT NULL DEFAULT '',
          duration TEXT NOT NULL DEFAULT '10:00',
          tags TEXT NOT NULL DEFAULT '[]',
          displayOrder INTEGER NOT NULL DEFAULT 0,
          status TEXT NOT NULL DEFAULT 'draft',
          createdAt TEXT NOT NULL,
          updatedAt TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS media (
          id TEXT PRIMARY KEY,
          fileName TEXT NOT NULL,
          originalName TEXT NOT NULL DEFAULT '',
          storagePath TEXT NOT NULL,
          downloadURL TEXT NOT NULL,
          mimeType TEXT NOT NULL,
          size INTEGER NOT NULL DEFAULT 0,
          folder TEXT NOT NULL DEFAULT 'cms-media',
          uploadedBy TEXT NOT NULL DEFAULT '',
          createdAt TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS assessments (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          courseId TEXT NOT NULL DEFAULT '',
          lessonId TEXT NOT NULL DEFAULT '',
          difficulty TEXT NOT NULL DEFAULT 'Intermediate',
          duration INTEGER NOT NULL DEFAULT 20,
          passingScore INTEGER NOT NULL DEFAULT 70,
          maximumAttempts INTEGER NOT NULL DEFAULT 5,
          status TEXT NOT NULL DEFAULT 'draft',
          createdAt TEXT NOT NULL,
          updatedAt TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS assessment_questions (
          id TEXT PRIMARY KEY,
          assessmentId TEXT NOT NULL,
          question TEXT NOT NULL,
          questionType TEXT NOT NULL DEFAULT 'multiple_choice',
          options TEXT NOT NULL DEFAULT '[]',
          correctAnswer TEXT NOT NULL DEFAULT '',
          explanation TEXT NOT NULL DEFAULT '',
          points INTEGER NOT NULL DEFAULT 1,
          difficulty TEXT NOT NULL DEFAULT 'Intermediate',
          sortOrder INTEGER NOT NULL DEFAULT 0,
          status TEXT NOT NULL DEFAULT 'draft',
          createdAt TEXT NOT NULL,
          updatedAt TEXT NOT NULL,
          FOREIGN KEY (assessmentId) REFERENCES assessments(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS assessment_attempts (
          id TEXT PRIMARY KEY,
          studentId TEXT NOT NULL,
          assessmentId TEXT NOT NULL,
          assessmentTitle TEXT NOT NULL DEFAULT '',
          submittedAnswers TEXT NOT NULL DEFAULT '{}',
          score INTEGER NOT NULL DEFAULT 0,
          percentage INTEGER NOT NULL DEFAULT 0,
          passed INTEGER NOT NULL DEFAULT 0,
          attemptNumber INTEGER NOT NULL DEFAULT 1,
          timeTaken INTEGER NOT NULL DEFAULT 0,
          submittedAt TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS student_progress (
          id TEXT PRIMARY KEY,
          studentId TEXT NOT NULL,
          courseId TEXT NOT NULL DEFAULT '',
          completedLessonIds TEXT NOT NULL DEFAULT '[]',
          passedAssessmentIds TEXT NOT NULL DEFAULT '[]',
          lastAccessedAt TEXT NOT NULL,
          updatedAt TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS certificates (
          id TEXT PRIMARY KEY,
          certificateId TEXT NOT NULL UNIQUE,
          studentId TEXT NOT NULL,
          courseId TEXT NOT NULL DEFAULT '',
          assessmentId TEXT NOT NULL DEFAULT '',
          studentName TEXT NOT NULL,
          courseTitle TEXT NOT NULL,
          score INTEGER NOT NULL DEFAULT 0,
          issueDate TEXT NOT NULL,
          verificationStatus TEXT NOT NULL DEFAULT 'verified'
        );

        CREATE TABLE IF NOT EXISTS contact_messages (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          email TEXT NOT NULL,
          subject TEXT NOT NULL DEFAULT 'General Inquiry',
          message TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'unread',
          createdAt TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS notifications (
          id TEXT PRIMARY KEY,
          recipientId TEXT NOT NULL,
          title TEXT NOT NULL,
          message TEXT NOT NULL,
          type TEXT NOT NULL DEFAULT 'info',
          read INTEGER NOT NULL DEFAULT 0,
          createdAt TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS activity_logs (
          id TEXT PRIMARY KEY,
          actorId TEXT NOT NULL,
          actorEmail TEXT NOT NULL DEFAULT '',
          action TEXT NOT NULL,
          resourceType TEXT NOT NULL,
          resourceId TEXT NOT NULL DEFAULT '',
          details TEXT NOT NULL DEFAULT '',
          createdAt TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS site_settings (
          id TEXT PRIMARY KEY,
          data TEXT NOT NULL,
          updatedAt TEXT NOT NULL
        );
      `);
    },
  },
  {
    id: '002_indexes_and_integrity',
    version: 2,
    description: 'Create query indexes for public publishing, lookups, and audit history',
    up: () => {
      db.exec(`
        CREATE INDEX IF NOT EXISTS idx_categories_status_order ON categories(status, displayOrder);
        CREATE INDEX IF NOT EXISTS idx_categories_slug ON categories(slug);
        CREATE INDEX IF NOT EXISTS idx_courses_status_order ON courses(status, displayOrder);
        CREATE INDEX IF NOT EXISTS idx_courses_slug ON courses(slug);
        CREATE INDEX IF NOT EXISTS idx_lessons_status_order ON lessons(status, lessonOrder);
        CREATE INDEX IF NOT EXISTS idx_lessons_category ON lessons(categoryId);
        CREATE INDEX IF NOT EXISTS idx_lessons_slug ON lessons(slug);
        CREATE INDEX IF NOT EXISTS idx_videos_status_order ON videos(status, displayOrder);
        CREATE INDEX IF NOT EXISTS idx_assessments_status ON assessments(status);
        CREATE INDEX IF NOT EXISTS idx_assessment_questions_assessment ON assessment_questions(assessmentId, sortOrder);
        CREATE INDEX IF NOT EXISTS idx_assessment_attempts_assessment ON assessment_attempts(assessmentId, submittedAt);
        CREATE INDEX IF NOT EXISTS idx_certificates_cert_id ON certificates(certificateId);
        CREATE INDEX IF NOT EXISTS idx_media_folder ON media(folder, createdAt);
        CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON activity_logs(createdAt);
      `);
    },
  },
  {
    id: '003_topic_studio_subtopics_versions',
    version: 3,
    description: 'Extend lessons with Topic Studio metadata, add relational nested subtopics, and add content version history',
    up: () => {
      const ensureColumn = (table: string, col: string, def: string) => {
        const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
        if (!cols.some((c) => c.name === col)) {
          db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
        }
      };

      ensureColumn('lessons', 'coverImage', "TEXT NOT NULL DEFAULT ''");
      ensureColumn('lessons', 'difficulty', "TEXT NOT NULL DEFAULT 'Intermediate'");
      ensureColumn('lessons', 'introHTML', "TEXT NOT NULL DEFAULT ''");
      ensureColumn('lessons', 'seoDescription', "TEXT NOT NULL DEFAULT ''");
      ensureColumn('lessons', 'relatedLessonIds', "TEXT NOT NULL DEFAULT '[]'");

      db.exec(`
        CREATE TABLE IF NOT EXISTS subtopics (
          id TEXT PRIMARY KEY,
          lessonId TEXT NOT NULL,
          parentSubtopicId TEXT DEFAULT NULL,
          title TEXT NOT NULL,
          slug TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          contentJSON TEXT NOT NULL DEFAULT '{}',
          sanitizedContentHTML TEXT NOT NULL DEFAULT '',
          icon TEXT NOT NULL DEFAULT 'FileText',
          attachments TEXT NOT NULL DEFAULT '[]',
          sortOrder INTEGER NOT NULL DEFAULT 0,
          status TEXT NOT NULL DEFAULT 'draft',
          publishedAt TEXT,
          createdAt TEXT NOT NULL,
          updatedAt TEXT NOT NULL,
          FOREIGN KEY (lessonId) REFERENCES lessons(id) ON DELETE CASCADE,
          FOREIGN KEY (parentSubtopicId) REFERENCES subtopics(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS content_versions (
          id TEXT PRIMARY KEY,
          entityType TEXT NOT NULL,
          entityId TEXT NOT NULL,
          versionNumber INTEGER NOT NULL,
          title TEXT NOT NULL,
          subtitle TEXT NOT NULL DEFAULT '',
          description TEXT NOT NULL DEFAULT '',
          introHTML TEXT NOT NULL DEFAULT '',
          sanitizedContentHTML TEXT NOT NULL DEFAULT '',
          contentJSON TEXT NOT NULL DEFAULT '{}',
          attachments TEXT NOT NULL DEFAULT '[]',
          metadataSnapshot TEXT NOT NULL DEFAULT '{}',
          status TEXT NOT NULL DEFAULT 'draft',
          changeSummary TEXT NOT NULL DEFAULT '',
          createdBy TEXT NOT NULL DEFAULT '',
          createdByEmail TEXT NOT NULL DEFAULT '',
          createdAt TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_lessons_updated ON lessons(updatedAt DESC);
        CREATE INDEX IF NOT EXISTS idx_subtopics_lesson ON subtopics(lessonId, sortOrder);
        CREATE INDEX IF NOT EXISTS idx_subtopics_parent ON subtopics(parentSubtopicId, sortOrder);
        CREATE INDEX IF NOT EXISTS idx_subtopics_status ON subtopics(status);
        CREATE INDEX IF NOT EXISTS idx_subtopics_slug ON subtopics(lessonId, slug);
        CREATE INDEX IF NOT EXISTS idx_content_versions_entity ON content_versions(entityType, entityId, versionNumber DESC);
      `);
    },
  },
  {
    id: '004_default_core_categories',
    version: 4,
    description: 'Ensure core ISOSENTINEL categories (Notes, Tutorial Videos, Tutorial Qns) exist',
    up: () => {
      const ts = new Date().toISOString();
      const defaults = [
        {
          id: 'cat_notes',
          name: 'Notes',
          slug: 'notes',
          description: 'Structured cybersecurity study notes, technical guides, and reference sheets.',
          icon: 'BookOpen',
          color: 'cyber-cyan',
          displayOrder: 0,
        },
        {
          id: 'cat_tutorial_videos',
          name: 'Tutorial Videos',
          slug: 'tutorial-videos',
          description: 'Step-by-step cybersecurity walkthroughs and lab video demonstrations.',
          icon: 'Video',
          color: 'cyber-pink',
          displayOrder: 1,
        },
        {
          id: 'cat_tutorial_qns',
          name: 'Tutorial Qns',
          slug: 'tutorial-qns',
          description: 'Practice questions, review scenarios, and interactive lab challenges.',
          icon: 'HelpCircle',
          color: 'emerald-400',
          displayOrder: 2,
        },
      ];

      const existsStmt = db.prepare('SELECT id FROM categories WHERE LOWER(slug) = ? OR LOWER(name) = ? LIMIT 1');
      const insertStmt = db.prepare(
        `INSERT OR IGNORE INTO categories (id, name, slug, description, icon, imageUrl, color, displayOrder, status, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, '', ?, ?, 'active', ?, ?)`
      );

      for (const cat of defaults) {
        const found = existsStmt.get(cat.slug, cat.name.toLowerCase());
        if (!found) {
          insertStmt.run(
            cat.id,
            cat.name,
            cat.slug,
            cat.description,
            cat.icon,
            cat.color,
            cat.displayOrder,
            ts,
            ts
          );
        }
      }
    },
  },
];

function runMigrations(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      version INTEGER NOT NULL,
      description TEXT NOT NULL,
      appliedAt TEXT NOT NULL
    );
  `);

  const checkStmt = db.prepare('SELECT 1 FROM schema_migrations WHERE id = ?');
  const markStmt = db.prepare(
    'INSERT INTO schema_migrations (id, version, description, appliedAt) VALUES (?, ?, ?, ?)'
  );

  for (const migration of MIGRATIONS) {
    const applied = checkStmt.get(migration.id);
    if (!applied) {
      const applyTx = db.transaction(() => {
        migration.up();
        markStmt.run(migration.id, migration.version, migration.description, new Date().toISOString());
      });
      applyTx();
    }
  }
}

runMigrations();

const existingSettings = db.prepare('SELECT id FROM site_settings WHERE id = ?').get('public');
if (!existingSettings) {
  db.prepare('INSERT INTO site_settings (id, data, updatedAt) VALUES (?, ?, ?)').run(
    'public',
    JSON.stringify(DEFAULT_SITE_SETTINGS),
    new Date().toISOString()
  );
}

export function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function resolveSafeUploadPath(relativeStoragePath: string): string | null {
  const normalized = relativeStoragePath.replace(/^\/+/, '');
  const candidate = path.resolve(UPLOADS_ROOT, normalized);
  if (!candidate.startsWith(UPLOADS_ROOT + path.sep)) {
    return null;
  }
  return candidate;
}

export interface BackupMetadata {
  fileName: string;
  size: number;
  createdAt: string;
}

export async function createDatabaseBackup(label = 'manual'): Promise<BackupMetadata> {
  const safeLabel = label.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'manual';
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const fileName = `isosentinel-${safeLabel}-${stamp}.db`;
  const destPath = path.resolve(BACKUPS_ROOT, fileName);
  await db.backup(destPath);
  const stat = fs.statSync(destPath);
  return {
    fileName,
    size: stat.size,
    createdAt: stat.mtime.toISOString(),
  };
}

export function listDatabaseBackups(): BackupMetadata[] {
  if (!fs.existsSync(BACKUPS_ROOT)) return [];
  return fs
    .readdirSync(BACKUPS_ROOT)
    .filter((f) => f.endsWith('.db'))
    .map((fileName) => {
      const fullPath = path.resolve(BACKUPS_ROOT, fileName);
      const stat = fs.statSync(fullPath);
      return {
        fileName,
        size: stat.size,
        createdAt: stat.mtime.toISOString(),
      };
    })
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}
