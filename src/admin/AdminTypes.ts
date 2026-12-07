export type AdminSection =
  | 'overview'
  | 'categories'
  | 'courses'
  | 'lessons'
  | 'editor'
  | 'documents'
  | 'media'
  | 'videos'
  | 'assessments'
  | 'progress'
  | 'certificates'
  | 'messages'
  | 'notifications'
  | 'logs'
  | 'site-settings'
  | 'admin-settings'
  | 'logout';

export interface AdminNavItem {
  id: AdminSection;
  label: string;
  group: string;
}

export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  { id: 'overview', label: 'Dashboard Overview', group: 'Command' },
  { id: 'editor', label: 'Topic Studio', group: 'Curriculum' },
  { id: 'lessons', label: 'Topics & Subtopics', group: 'Curriculum' },
  { id: 'categories', label: 'Categories', group: 'Curriculum' },
  { id: 'courses', label: 'Courses', group: 'Curriculum' },
  { id: 'documents', label: 'Documents Vault', group: 'Assets' },
  { id: 'media', label: 'Media Library', group: 'Assets' },
  { id: 'videos', label: 'Tutorial Videos', group: 'Assets' },
  { id: 'assessments', label: 'Quizzes & Exams', group: 'Assessment' },
  { id: 'progress', label: 'Quiz Telemetry', group: 'Assessment' },
  { id: 'certificates', label: 'Certificates', group: 'Assessment' },
  { id: 'messages', label: 'Contact Messages', group: 'Operations' },
  { id: 'notifications', label: 'Announcements', group: 'Operations' },
  { id: 'logs', label: 'Activity Logs', group: 'Operations' },
  { id: 'site-settings', label: 'Website Settings', group: 'System' },
  { id: 'admin-settings', label: 'Admin Roles & Backups', group: 'System' },
  { id: 'logout', label: 'Sign Out', group: 'System' },
];
