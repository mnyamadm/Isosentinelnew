import {
  ActivityLog,
  AdminRecord,
  AppNotification,
  AppSettings,
  Assessment,
  AssessmentAttempt,
  AssessmentQuestionAdmin,
  Category,
  CertificateRecord,
  ContactMessage,
  ContentVersion,
  Course,
  Lesson,
  MediaItem,
  StorageFolder,
  StudentProgressRecord,
  Subtopic,
  TopicSearchParams,
  TopicSearchResult,
  UploadFolder,
  UserProfile,
  VideoItem,
} from '../types/lms';
import { removeLessonFromProgress } from '../lib/progress';

export const DEFAULT_SITE_SETTINGS: AppSettings = {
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
  allowStudentRegistration: true,
  defaultPassingScore: 70,
  certificateIssuerTitle: 'Director of Academy Intelligence',
};

// Kept strictly in React/JS memory (never localStorage/sessionStorage); HttpOnly cookie handles reload persistence.
let inMemoryAuthToken: string | null = null;
let inMemoryCsrfToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryAuthToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryAuthToken;
}

export function setCsrfToken(token: string | null): void {
  inMemoryCsrfToken = token;
}

export function getCsrfToken(): string | null {
  return inMemoryCsrfToken;
}

export async function ensureCsrfToken(): Promise<string | null> {
  if (inMemoryCsrfToken) return inMemoryCsrfToken;
  try {
    const res = await fetch('/api/csrf', {
      credentials: 'include',
      headers: { 'X-Requested-With': 'ISOSENTINEL' },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { csrfToken?: string };
    if (data?.csrfToken) {
      inMemoryCsrfToken = data.csrfToken;
    }
    return inMemoryCsrfToken;
  } catch {
    return null;
  }
}

export function notifyContentUpdated(): void {
  window.dispatchEvent(new Event('lms-content-updated'));
}

export async function apiRequest<T = unknown>(
  path: string,
  options: RequestInit & { requireAuthToken?: boolean } = {}
): Promise<T> {
  const { requireAuthToken = true, headers, ...rest } = options;
  const method = String(rest.method || 'GET').toUpperCase();
  const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);

  if (isMutation && !inMemoryCsrfToken) {
    await ensureCsrfToken();
  }

  const hdrs: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'ISOSENTINEL',
    ...((headers as Record<string, string>) || {}),
  };

  if (isMutation && inMemoryCsrfToken) {
    hdrs['X-CSRF-Token'] = inMemoryCsrfToken;
  }

  if (requireAuthToken && inMemoryAuthToken) {
    hdrs.Authorization = `Bearer ${inMemoryAuthToken}`;
  }

  const res = await fetch(path, {
    credentials: 'include',
    ...rest,
    headers: hdrs,
  });

  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { error: text || 'Unexpected server response.' };
  }

  if (typeof json.csrfToken === 'string' && json.csrfToken) {
    inMemoryCsrfToken = json.csrfToken;
  }

  if (!res.ok) {
    throw new Error(String(json.error || `Request failed with status ${res.status}`));
  }

  return json as T;
}

// ==================== LOCAL UPLOAD & MEDIA ====================

const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'];
const ALLOWED_IMAGE_EXT = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];
const ALLOWED_DOC_TYPES = [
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
];
const ALLOWED_DOC_EXT = ['.pdf', '.docx', '.pptx', '.xlsx', '.doc', '.txt', '.md', '.csv', '.zip'];
const ALLOWED_VIDEO_TYPES = [
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/ogg',
  'video/x-m4v',
  'video/3gpp',
  'video/x-matroska',
];
const ALLOWED_VIDEO_EXT = ['.mp4', '.webm', '.mov', '.ogg', '.m4v', '.3gp', '.mkv'];

function getFileExtension(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot >= 0 ? name.slice(dot).toLowerCase() : '';
}

function isGenericOrAllowedType(fileType: string, allowed: string[]): boolean {
  const normalized = (fileType || '').toLowerCase().split(';')[0].trim();
  return !normalized || normalized === 'application/octet-stream' || allowed.includes(normalized);
}

export function validateUploadFile(file: File, folder: UploadFolder = 'auto'): string | null {
  if (!file) return 'No file selected.';
  const maxImage = 15 * 1024 * 1024;
  const maxDoc = 25 * 1024 * 1024;
  const maxVideo = 150 * 1024 * 1024;
  const ext = getFileExtension(file.name);

  const isImg = ALLOWED_IMAGE_EXT.includes(ext) && isGenericOrAllowedType(file.type, ALLOWED_IMAGE_TYPES);
  const isDoc = ALLOWED_DOC_EXT.includes(ext) && isGenericOrAllowedType(file.type, ALLOWED_DOC_TYPES);
  const isVideo = ALLOWED_VIDEO_EXT.includes(ext) && isGenericOrAllowedType(file.type, ALLOWED_VIDEO_TYPES);

  if (folder === 'auto') {
    if (!isImg && !isDoc && !isVideo) {
      return 'Unsupported file. Select an image (PNG, JPG, WEBP, GIF), document (PDF, DOCX, PPTX, XLSX, TXT, MD, CSV, ZIP), or video (MP4, MOV, M4V, WebM, OGG, 3GP, MKV).';
    }
    if (isVideo && file.size > maxVideo) return 'Video exceeds 150 MB limit.';
    if (isDoc && file.size > maxDoc) return 'Document exceeds 25 MB limit.';
    if (isImg && file.size > maxImage) return 'Image exceeds 15 MB limit.';
    return null;
  }

  if (folder === 'videos') {
    if (!isVideo) {
      return 'Only MP4, MOV, M4V, WebM, OGG, 3GP, or MKV video files are allowed.';
    }
    if (file.size > maxVideo) return 'Video exceeds 150 MB limit.';
    return null;
  }

  if (folder === 'lesson-docs') {
    if (!isDoc && !isImg) {
      return 'Unsupported document format. Allowed: PDF, DOCX, PPTX, XLSX, TXT, MD, CSV, ZIP, or PNG/JPG/WEBP/GIF images.';
    }
    if (file.size > maxDoc) return 'Document exceeds 25 MB limit.';
    return null;
  }

  if (!isImg) {
    return 'Only PNG, JPG, WEBP, or GIF images are allowed.';
  }
  if (file.size > maxImage) return 'Image exceeds 15 MB limit.';
  return null;
}

export async function uploadFileToStorage(
  file: File,
  folder: UploadFolder = 'auto',
  onProgress?: (pct: number) => void
): Promise<MediaItem> {
  const err = validateUploadFile(file, folder);
  if (err) throw new Error(err);

  const csrf = inMemoryCsrfToken || (await ensureCsrfToken());

  const formData = new FormData();
  formData.append('folder', folder);
  formData.append('file', file);

  return new Promise<MediaItem>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/media/upload', true);
    xhr.withCredentials = true;
    xhr.setRequestHeader('X-Requested-With', 'ISOSENTINEL');
    if (csrf) {
      xhr.setRequestHeader('X-CSRF-Token', csrf);
    }
    if (inMemoryAuthToken) {
      xhr.setRequestHeader('Authorization', `Bearer ${inMemoryAuthToken}`);
    }

    xhr.upload.onprogress = (ev) => {
      if (onProgress && ev.lengthComputable && ev.total > 0) {
        onProgress(Math.round((ev.loaded / ev.total) * 100));
      }
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(parsed as MediaItem);
        } else {
          reject(new Error(parsed.error || `Upload failed with status ${xhr.status}`));
        }
      } catch {
        reject(new Error('Unexpected upload response from server.'));
      }
    };

    xhr.onerror = () => reject(new Error('Network error while uploading file.'));
    xhr.send(formData);
  });
}

export async function registerExternalMedia(payload: {
  url: string;
  originalName?: string;
  kind?: 'image' | 'video' | 'document';
  folder?: UploadFolder;
  mimeType?: string;
}): Promise<MediaItem> {
  return apiRequest<MediaItem>('/api/media/external', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function renameMediaItem(id: string, originalName: string): Promise<MediaItem> {
  return apiRequest<MediaItem>(`/api/media/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ originalName }),
  });
}

export async function replaceMediaFile(
  id: string,
  file: File,
  folder: UploadFolder,
  onProgress?: (pct: number) => void
): Promise<MediaItem> {
  const err = validateUploadFile(file, folder);
  if (err) throw new Error(err);

  const csrf = inMemoryCsrfToken || (await ensureCsrfToken());

  const formData = new FormData();
  formData.append('file', file);

  return new Promise<MediaItem>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api/media/${encodeURIComponent(id)}/replace`, true);
    xhr.withCredentials = true;
    xhr.setRequestHeader('X-Requested-With', 'ISOSENTINEL');
    if (csrf) {
      xhr.setRequestHeader('X-CSRF-Token', csrf);
    }
    if (inMemoryAuthToken) {
      xhr.setRequestHeader('Authorization', `Bearer ${inMemoryAuthToken}`);
    }
    xhr.upload.onprogress = (ev) => {
      if (onProgress && ev.lengthComputable && ev.total > 0) {
        onProgress(Math.round((ev.loaded / ev.total) * 100));
      }
    };
    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(parsed as MediaItem);
        } else {
          reject(new Error(parsed.error || `Replacement failed with status ${xhr.status}`));
        }
      } catch {
        reject(new Error('Unexpected replacement response from server.'));
      }
    };
    xhr.onerror = () => reject(new Error('Network error while replacing file.'));
    xhr.send(formData);
  });
}

export async function deleteMediaRecord(item: MediaItem): Promise<void> {
  await apiRequest(`/api/media/${item.id}`, { method: 'DELETE' });
}

// ==================== CONTENT FETCH & POLLING SUBSCRIPTIONS ====================

function createPollingSubscription<T>(
  fetcher: () => Promise<T>,
  onData: (data: T) => void,
  onError?: (err: Error) => void,
  intervalMs = 30000
): () => void {
  let active = true;

  const run = async () => {
    try {
      const data = await fetcher();
      if (active) onData(data);
    } catch (err) {
      if (active && onError) {
        onError(err instanceof Error ? err : new Error('Failed to load content.'));
      }
    }
  };

  void run();
  const handleEvent = () => {
    void run();
  };
  window.addEventListener('lms-content-updated', handleEvent);
  const timer = window.setInterval(() => {
    void run();
  }, intervalMs);

  return () => {
    active = false;
    window.removeEventListener('lms-content-updated', handleEvent);
    window.clearInterval(timer);
  };
}

export function subscribePublicSettings(onData: (settings: AppSettings) => void): () => void {
  return createPollingSubscription(
    () =>
      apiRequest<AppSettings>('/api/settings/public', { requireAuthToken: false })
        .then((s) => ({ ...DEFAULT_SITE_SETTINGS, ...s }))
        .catch(() => DEFAULT_SITE_SETTINGS),
    onData
  );
}

export function subscribeCategories(
  includeAll: boolean,
  onData: (items: Category[]) => void,
  onError?: (err: Error) => void
): () => void {
  const qs = includeAll ? '?scope=all' : '';
  return createPollingSubscription(
    () => apiRequest<Category[]>(`/api/categories${qs}`, { requireAuthToken: includeAll }),
    onData,
    onError
  );
}

export function subscribeCourses(
  includeAll: boolean,
  onData: (items: Course[]) => void,
  onError?: (err: Error) => void
): () => void {
  const qs = includeAll ? '?scope=all' : '';
  return createPollingSubscription(
    () => apiRequest<Course[]>(`/api/courses${qs}`, { requireAuthToken: includeAll }),
    onData,
    onError
  );
}

export function subscribeLessons(
  includeAll: boolean,
  onData: (items: Lesson[]) => void,
  onError?: (err: Error) => void
): () => void {
  const qs = includeAll ? '?scope=all' : '';
  return createPollingSubscription(
    () => apiRequest<Lesson[]>(`/api/lessons${qs}`, { requireAuthToken: includeAll }),
    onData,
    onError
  );
}

export function subscribeVideos(
  includeAll: boolean,
  onData: (items: VideoItem[]) => void,
  onError?: (err: Error) => void
): () => void {
  const qs = includeAll ? '?scope=all' : '';
  return createPollingSubscription(
    () => apiRequest<VideoItem[]>(`/api/videos${qs}`, { requireAuthToken: includeAll }),
    onData,
    onError
  );
}

export function subscribeAssessments(
  includeAll: boolean,
  onData: (items: Assessment[]) => void,
  onError?: (err: Error) => void
): () => void {
  const qs = includeAll ? '?scope=all' : '';
  return createPollingSubscription(
    () => apiRequest<Assessment[]>(`/api/assessments${qs}`, { requireAuthToken: includeAll }),
    onData,
    onError
  );
}

// ==================== ADMIN CRUD VIA BACKEND API ====================

export async function saveCategory(payload: Partial<Category>, isNew: boolean): Promise<Category> {
  const res = isNew
    ? await apiRequest<Category>('/api/categories', { method: 'POST', body: JSON.stringify(payload) })
    : await apiRequest<Category>(`/api/categories/${payload.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
  notifyContentUpdated();
  return res;
}

export async function deleteCategorySafe(id: string, reassignTo?: string): Promise<void> {
  const qs = reassignTo ? `?reassignTo=${encodeURIComponent(reassignTo)}` : '';
  await apiRequest(`/api/categories/${id}${qs}`, { method: 'DELETE' });
  notifyContentUpdated();
}

export async function saveCourse(payload: Partial<Course>, isNew: boolean): Promise<Course> {
  const res = isNew
    ? await apiRequest<Course>('/api/courses', { method: 'POST', body: JSON.stringify(payload) })
    : await apiRequest<Course>(`/api/courses/${payload.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
  notifyContentUpdated();
  return res;
}

export async function deleteCourse(id: string): Promise<void> {
  await apiRequest(`/api/courses/${id}`, { method: 'DELETE' });
  notifyContentUpdated();
}

export async function saveLesson(
  payload: Partial<Lesson> & { isAutoSave?: boolean; saveVersion?: boolean; changeSummary?: string },
  isNew: boolean
): Promise<Lesson> {
  const res = isNew
    ? await apiRequest<Lesson>('/api/lessons', { method: 'POST', body: JSON.stringify(payload) })
    : await apiRequest<Lesson>(`/api/lessons/${payload.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
  if (!payload.isAutoSave) {
    notifyContentUpdated();
  }
  return res;
}

export async function duplicateLesson(id: string): Promise<Lesson> {
  const res = await apiRequest<Lesson>(`/api/lessons/${encodeURIComponent(id)}/duplicate`, { method: 'POST' });
  notifyContentUpdated();
  return res;
}

export async function deleteLessonRecord(id: string): Promise<void> {
  await apiRequest(`/api/lessons/${id}`, { method: 'DELETE' });
  removeLessonFromProgress(id);
  notifyContentUpdated();
}

export async function searchTopics(params: TopicSearchParams): Promise<TopicSearchResult> {
  const qs = new URLSearchParams();
  if (params.scope) qs.set('scope', params.scope);
  if (params.q) qs.set('q', params.q);
  if (params.status) qs.set('status', params.status);
  if (params.categoryId) qs.set('categoryId', params.categoryId);
  if (params.difficulty) qs.set('difficulty', params.difficulty);
  if (params.recentDays) qs.set('recentDays', String(params.recentDays));
  if (params.sort) qs.set('sort', params.sort);
  if (params.page) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));
  return apiRequest<TopicSearchResult>(`/api/topics/search?${qs.toString()}`, {
    requireAuthToken: params.scope === 'all',
  });
}

export async function fetchSubtopics(lessonId: string): Promise<Subtopic[]> {
  return apiRequest<Subtopic[]>(`/api/lessons/${encodeURIComponent(lessonId)}/subtopics`);
}

export async function createSubtopic(lessonId: string, payload: Partial<Subtopic>): Promise<Subtopic> {
  const res = await apiRequest<Subtopic>(`/api/lessons/${encodeURIComponent(lessonId)}/subtopics`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  notifyContentUpdated();
  return res;
}

export async function updateSubtopic(
  id: string,
  payload: Partial<Subtopic> & { isAutoSave?: boolean; saveVersion?: boolean; changeSummary?: string }
): Promise<Subtopic> {
  const res = await apiRequest<Subtopic>(`/api/subtopics/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  if (!payload.isAutoSave) {
    notifyContentUpdated();
  }
  return res;
}

export async function deleteSubtopic(id: string): Promise<void> {
  await apiRequest(`/api/subtopics/${encodeURIComponent(id)}`, { method: 'DELETE' });
  notifyContentUpdated();
}

export async function moveSubtopic(
  id: string,
  targetLessonId: string,
  targetParentSubtopicId: string | null = null
): Promise<Subtopic> {
  const res = await apiRequest<Subtopic>(`/api/subtopics/${encodeURIComponent(id)}/move`, {
    method: 'POST',
    body: JSON.stringify({ targetLessonId, targetParentSubtopicId }),
  });
  notifyContentUpdated();
  return res;
}

export async function duplicateSubtopic(id: string): Promise<Subtopic> {
  const res = await apiRequest<Subtopic>(`/api/subtopics/${encodeURIComponent(id)}/duplicate`, {
    method: 'POST',
  });
  notifyContentUpdated();
  return res;
}

export async function reorderSubtopics(
  lessonId: string,
  items: Array<{ id: string; parentSubtopicId: string | null; sortOrder: number }>
): Promise<Subtopic[]> {
  const res = await apiRequest<Subtopic[]>(`/api/lessons/${encodeURIComponent(lessonId)}/subtopics/reorder`, {
    method: 'POST',
    body: JSON.stringify({ items }),
  });
  notifyContentUpdated();
  return res;
}

export async function fetchContentVersions(entityType: 'lesson' | 'subtopic', entityId: string): Promise<ContentVersion[]> {
  return apiRequest<ContentVersion[]>(`/api/versions/${entityType}/${encodeURIComponent(entityId)}`);
}

export async function restoreContentVersion(versionId: string): Promise<{ restoredType: 'lesson' | 'subtopic'; entity: Lesson | Subtopic }> {
  const res = await apiRequest<{ restoredType: 'lesson' | 'subtopic'; entity: Lesson | Subtopic }>(
    `/api/versions/${encodeURIComponent(versionId)}/restore`,
    { method: 'POST' }
  );
  notifyContentUpdated();
  return res;
}

export async function saveVideo(payload: Partial<VideoItem>, isNew: boolean): Promise<VideoItem> {
  const res = isNew
    ? await apiRequest<VideoItem>('/api/videos', { method: 'POST', body: JSON.stringify(payload) })
    : await apiRequest<VideoItem>(`/api/videos/${payload.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
  notifyContentUpdated();
  return res;
}

export async function deleteVideo(id: string): Promise<void> {
  await apiRequest(`/api/videos/${id}`, { method: 'DELETE' });
  notifyContentUpdated();
}

export async function saveAssessmentWithQuestions(
  assessment: Partial<Assessment>,
  questions: Array<Partial<AssessmentQuestionAdmin>>
): Promise<Assessment> {
  const res = await apiRequest<Assessment>('/api/assessments', {
    method: 'POST',
    body: JSON.stringify({ ...assessment, questions }),
  });
  notifyContentUpdated();
  return res;
}

export async function deleteAssessment(id: string): Promise<void> {
  await apiRequest(`/api/assessments/${id}`, { method: 'DELETE' });
  removeLessonFromProgress(id);
  notifyContentUpdated();
}

// ==================== ADMIN OPERATIONAL FETCHERS ====================

export async function fetchAllMedia(): Promise<MediaItem[]> {
  return apiRequest<MediaItem[]>('/api/media');
}

export async function fetchAllUsers(): Promise<UserProfile[]> {
  return apiRequest<UserProfile[]>('/api/students');
}

export async function updateStudentAccount(uid: string, updates: Partial<UserProfile>): Promise<void> {
  await apiRequest(`/api/students/${uid}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
}

export async function fetchAllStudentProgress(): Promise<StudentProgressRecord[]> {
  return apiRequest<StudentProgressRecord[]>('/api/progress');
}

export async function fetchAllAttempts(): Promise<AssessmentAttempt[]> {
  return apiRequest<AssessmentAttempt[]>('/api/attempts');
}

export async function fetchAllCertificates(): Promise<CertificateRecord[]> {
  return apiRequest<CertificateRecord[]>('/api/certificates?scope=all');
}

export async function updateCertificateStatus(
  certificateId: string,
  verificationStatus: 'verified' | 'revoked'
): Promise<void> {
  await apiRequest(`/api/certificates/${certificateId}`, {
    method: 'PATCH',
    body: JSON.stringify({ verificationStatus }),
  });
}

export async function fetchContactMessages(): Promise<ContactMessage[]> {
  return apiRequest<ContactMessage[]>('/api/contact');
}

export async function updateContactMessageStatus(id: string, status: 'unread' | 'read' | 'resolved'): Promise<void> {
  await apiRequest(`/api/contact/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export async function deleteContactMessage(id: string): Promise<void> {
  await apiRequest(`/api/contact/${id}`, { method: 'DELETE' });
}

export async function fetchNotifications(uid?: string): Promise<AppNotification[]> {
  const qs = uid ? '' : '?scope=all';
  return apiRequest<AppNotification[]>(`/api/notifications${qs}`);
}

export async function sendNotification(payload: {
  recipientId: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'security';
}): Promise<void> {
  await apiRequest('/api/notifications', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function markNotificationRead(id: string): Promise<void> {
  await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
}

export async function fetchActivityLogs(): Promise<ActivityLog[]> {
  return apiRequest<ActivityLog[]>('/api/logs');
}

export async function savePublicSettings(settings: AppSettings): Promise<void> {
  await apiRequest('/api/settings/public', {
    method: 'PUT',
    body: JSON.stringify(settings),
  });
  notifyContentUpdated();
}

export async function fetchAdmins(): Promise<AdminRecord[]> {
  return apiRequest<AdminRecord[]>('/api/admins');
}

export async function saveAdminMember(record: {
  uid?: string;
  email: string;
  fullName: string;
  password?: string;
  role: 'admin' | 'instructor' | 'content_editor';
  status: 'active' | 'revoked';
}): Promise<void> {
  await apiRequest('/api/admins', {
    method: 'POST',
    body: JSON.stringify(record),
  });
}

export async function removeAdminMember(uid: string): Promise<void> {
  await apiRequest(`/api/admins/${uid}`, { method: 'DELETE' });
}

export interface DatabaseBackupInfo {
  fileName: string;
  size: number;
  createdAt: string;
  downloadUrl?: string;
}

export async function fetchBackups(): Promise<DatabaseBackupInfo[]> {
  return apiRequest<DatabaseBackupInfo[]>('/api/admin/backups');
}

export async function triggerBackup(): Promise<DatabaseBackupInfo> {
  return apiRequest<DatabaseBackupInfo>('/api/admin/backups', { method: 'POST' });
}

export async function downloadMysqlBackupSql(): Promise<string> {
  const hdrs: Record<string, string> = {
    'X-Requested-With': 'ISOSENTINEL',
  };
  if (inMemoryAuthToken) {
    hdrs.Authorization = `Bearer ${inMemoryAuthToken}`;
  }
  const res = await fetch('/api/admin/backups/export', {
    credentials: 'include',
    headers: hdrs,
  });
  if (!res.ok) {
    const text = await res.text();
    let msg = `Export failed with status ${res.status}`;
    try {
      const parsed = JSON.parse(text) as { error?: string };
      if (parsed.error) msg = parsed.error;
    } catch {
      if (text) msg = text;
    }
    throw new Error(msg);
  }
  const blob = await res.blob();
  const disp = res.headers.get('Content-Disposition') || '';
  const match = disp.match(/filename="([^"]+)"/);
  const fileName = match?.[1] || `isosentinel-mysql-backup-${new Date().toISOString().slice(0, 10)}.sql`;

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  return fileName;
}

export async function fetchLessonById(idOrSlug: string): Promise<Lesson> {
  return apiRequest<Lesson>(`/api/lessons/${encodeURIComponent(idOrSlug)}`);
}
