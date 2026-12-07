export type UserRole = 'student' | 'admin' | 'instructor' | 'content_editor';
export type AccountStatus = 'active' | 'suspended';
export type PublishStatus = 'draft' | 'published' | 'unpublished';
export type CourseStatus = 'draft' | 'published' | 'archived';
export type DifficultyLevel = 'Beginner' | 'Intermediate' | 'Advanced' | 'Expert';
export type QuestionType = 'multiple_choice' | 'true_false' | 'multiple_select' | 'short_answer';
export type StorageFolder = 'cms-media' | 'lesson-docs' | 'course-assets' | 'videos';
export type UploadFolder = StorageFolder | 'auto';

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  photoURL?: string;
  role: UserRole;
  accountStatus: AccountStatus;
  bio?: string;
  adminNotes?: string;
  enrolledCourseIds?: string[];
  createdAt?: string;
  updatedAt?: string;
  lastLoginAt?: string;
}

export interface AdminRecord {
  uid: string;
  email: string;
  fullName: string;
  role: 'admin' | 'instructor' | 'content_editor';
  status: 'active' | 'revoked';
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  icon: string;
  imageUrl?: string;
  color: string;
  displayOrder: number;
  status: 'active' | 'inactive';
  createdAt?: string;
  updatedAt?: string;
}

export interface Course {
  id: string;
  title: string;
  slug: string;
  shortDescription: string;
  description: string;
  categoryIds: string[];
  thumbnailUrl?: string;
  icon?: string;
  difficulty: DifficultyLevel;
  instructorId: string;
  instructorName: string;
  learningObjectives: string[];
  prerequisites: string[];
  estimatedDuration: string;
  language: string;
  displayOrder: number;
  seoTitle?: string;
  seoDescription?: string;
  status: CourseStatus;
  publishedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface LessonAttachment {
  id: string;
  name: string;
  url: string;
  storagePath?: string;
  mimeType: string;
  size: number;
}

export interface Subtopic {
  id: string;
  lessonId: string;
  parentSubtopicId?: string | null;
  title: string;
  slug: string;
  description: string;
  contentJSON?: Record<string, unknown>;
  sanitizedContentHTML?: string;
  icon: string;
  attachments?: LessonAttachment[];
  sortOrder: number;
  status: PublishStatus;
  publishedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Lesson {
  id: string;
  courseId?: string;
  categoryId: string;
  title: string;
  subtitle?: string;
  slug: string;
  description: string;
  introHTML?: string;
  coverImage?: string;
  difficulty?: DifficultyLevel;
  seoDescription?: string;
  relatedLessonIds?: string[];
  contentJSON?: Record<string, unknown>;
  sanitizedContentHTML?: string;
  attachments?: LessonAttachment[];
  videoReferences?: string[];
  learningObjectives?: string[];
  lessonOrder: number;
  estimatedDuration?: string;
  tags: string[];
  icon: string;
  status: PublishStatus;
  authorId: string;
  authorName?: string;
  subtopicCount?: number;
  subtopics?: Subtopic[];
  publishedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ContentVersion {
  id: string;
  entityType: 'lesson' | 'subtopic';
  entityId: string;
  versionNumber: number;
  title: string;
  subtitle?: string;
  description?: string;
  introHTML?: string;
  sanitizedContentHTML: string;
  contentJSON?: Record<string, unknown>;
  attachments?: LessonAttachment[];
  metadataSnapshot?: Record<string, unknown>;
  status: PublishStatus;
  changeSummary: string;
  createdBy: string;
  createdByEmail: string;
  createdAt: string;
}

export interface TopicSearchParams {
  scope?: 'all' | 'published';
  q?: string;
  status?: 'all' | PublishStatus;
  categoryId?: string;
  difficulty?: string;
  recentDays?: number;
  sort?: 'updated_desc' | 'created_desc' | 'published_desc' | 'title_asc' | 'status';
  page?: number;
  limit?: number;
}

export interface TopicSearchResult {
  items: Lesson[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface VideoItem {
  id: string;
  title: string;
  description: string;
  courseId?: string;
  categoryId?: string;
  videoUrl: string;
  storagePath?: string;
  thumbnailUrl?: string;
  duration: string;
  tags: string[];
  displayOrder: number;
  status: PublishStatus;
  createdAt?: string;
  updatedAt?: string;
}

export interface MediaItem {
  id: string;
  fileName: string;
  originalName?: string;
  storagePath: string;
  downloadURL: string;
  mimeType: string;
  size: number;
  folder: StorageFolder;
  sourceType?: 'upload' | 'external';
  externalProvider?: string;
  uploadedBy: string;
  createdAt?: string;
}

export interface Assessment {
  id: string;
  title: string;
  description: string;
  courseId?: string;
  lessonId?: string;
  difficulty: DifficultyLevel;
  duration: number;
  passingScore: number;
  maximumAttempts: number;
  status: PublishStatus;
  createdAt?: string;
  updatedAt?: string;
}

export interface AssessmentQuestionPublic {
  id: string;
  assessmentId: string;
  question: string;
  questionType: QuestionType;
  options: string[];
  points: number;
  difficulty: DifficultyLevel;
  order: number;
  status: PublishStatus;
}

export interface AssessmentQuestionAdmin extends AssessmentQuestionPublic {
  correctAnswer: string;
  explanation?: string;
}

export interface AssessmentAttempt {
  id: string;
  studentId: string;
  assessmentId: string;
  assessmentTitle?: string;
  submittedAnswers?: Record<string, string | string[]>;
  score: number;
  percentage: number;
  passed: boolean;
  attemptNumber: number;
  timeTaken?: number;
  submittedAt?: string;
}

export interface QuestionFeedback {
  questionId: string;
  question: string;
  correct: boolean;
  submittedAnswer: string | string[];
  correctAnswer: string;
  explanation: string;
  pointsEarned: number;
  pointsPossible: number;
}

export interface StudentProgressRecord {
  id: string;
  studentId: string;
  courseId?: string;
  completedLessonIds: string[];
  passedAssessmentIds: string[];
  lastAccessedAt?: string;
  updatedAt?: string;
}

export interface CertificateRecord {
  id: string;
  certificateId: string;
  studentId: string;
  courseId?: string;
  assessmentId?: string;
  studentName: string;
  courseTitle: string;
  score: number;
  issueDate: string;
  verificationStatus: 'verified' | 'revoked';
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: 'unread' | 'read' | 'resolved';
  createdAt?: string;
}

export interface AppNotification {
  id: string;
  recipientId: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'security';
  read: boolean;
  createdAt?: string;
}

export interface ActivityLog {
  id: string;
  actorId: string;
  actorEmail?: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  details?: string;
  createdAt?: string;
}

export interface AppSettings {
  platformName: string;
  tagline: string;
  heroHeading: string;
  heroSubheading: string;
  contactEmail: string;
  contactWhatsApp: string;
  headquarters: string;
  marqueeText: string;
  maintenanceMode: boolean;
  allowStudentRegistration: boolean;
  defaultPassingScore: number;
  certificateIssuerTitle: string;
  updatedAt?: string;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120) || 'untitled';
}

export function isSafeHttpUrl(raw: string): boolean {
  if (!raw) return false;
  if (raw.startsWith('/uploads/') && !raw.includes('..')) {
    return true;
  }
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export type VideoWidthOption = '100%' | '75%' | '50%';
export type VideoAspectRatioOption = '16/9' | '4/3' | '1/1' | 'auto';

export function normalizeVideoWidth(val: unknown): VideoWidthOption {
  if (val === '75%' || val === '50%' || val === '100%') return val;
  return '100%';
}

export function normalizeVideoAspectRatio(val: unknown): VideoAspectRatioOption {
  if (val === '16/9' || val === '4/3' || val === '1/1' || val === 'auto') return val;
  return '16/9';
}

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
  'youtu.be',
]);

const VIMEO_HOSTS = new Set(['vimeo.com', 'www.vimeo.com', 'player.vimeo.com']);

export function getTrustedVideoEmbedUrl(
  rawInput: string
): { type: 'iframe' | 'video' | 'external' | 'unsupported'; src: string } {
  const raw = rawInput.trim();
  if (!isSafeHttpUrl(raw)) return { type: 'unsupported', src: '' };
  if (raw.startsWith('/uploads/')) {
    return { type: 'video', src: raw };
  }
  try {
    const u = new URL(raw);
    const host = u.hostname.toLowerCase();

    if (YOUTUBE_HOSTS.has(host)) {
      let id = '';
      if (host === 'youtu.be') {
        id = u.pathname.replace(/^\//, '').split('/')[0] || '';
      } else if (u.pathname.startsWith('/embed/') || u.pathname.startsWith('/shorts/') || u.pathname.startsWith('/live/')) {
        id = u.pathname.split('/')[2] || '';
      } else {
        id = u.searchParams.get('v') || '';
      }
      if (/^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
        return { type: 'iframe', src: `https://www.youtube-nocookie.com/embed/${id}` };
      }
      return { type: 'external', src: raw };
    }

    if (VIMEO_HOSTS.has(host)) {
      const id = u.pathname.split('/').filter(Boolean).pop() || '';
      if (/^\d{4,15}$/.test(id)) {
        return { type: 'iframe', src: `https://player.vimeo.com/video/${id}` };
      }
      return { type: 'external', src: raw };
    }

    if (u.pathname.startsWith('/uploads/') || /\.(mp4|webm|ogg|mov|m4v|3gp|mkv)$/i.test(u.pathname)) {
      return { type: 'video', src: raw };
    }

    return { type: 'external', src: raw };
  } catch {
    return { type: 'unsupported', src: '' };
  }
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(sizes.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export function estimateReadingTime(text: string): string {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.ceil(words / 200));
  return `${minutes} min read`;
}

export function formatDateTimeReadable(iso?: string): string {
  if (!iso) return 'Not set';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Not set';
  const datePart = date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const timePart = date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  return `${datePart}, ${timePart}`;
}
