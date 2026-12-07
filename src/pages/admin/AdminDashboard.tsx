import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Menu, Shield, X } from 'lucide-react';
import { ADMIN_NAV_ITEMS, AdminSection } from '../../admin/AdminTypes';
import { useAuth } from '../../context/AuthContext';
import {
  ActivityLog,
  AdminRecord,
  AppNotification,
  AssessmentAttempt,
  CertificateRecord,
  ContactMessage,
  Lesson,
  MediaItem,
} from '../../types/lms';
import {
  fetchActivityLogs,
  fetchAdmins,
  fetchAllAttempts,
  fetchAllCertificates,
  fetchAllMedia,
  fetchContactMessages,
  fetchNotifications,
} from '../../services/lmsService';
import { AdminOverview } from '../../admin/modules/AdminOverview';
import {
  CategoriesManager,
  CoursesManager,
  LessonsManager,
  NotesEditorWorkspace,
} from '../../admin/modules/CurriculumManagers';
import { LibraryManager, VideosManager } from '../../admin/modules/MediaAndVideosManagers';
import {
  AssessmentsManager,
  CertificatesManager,
  StudentProgressView,
} from '../../admin/modules/AssessmentsAndStudentsManagers';
import {
  ActivityLogsView,
  AdminSettingsManager,
  ContactMessagesManager,
  NotificationsManager,
  WebsiteSettingsManager,
} from '../../admin/modules/OperationsAndSettingsManagers';
import { cn } from '../../lib/utils';

export const AdminDashboard = () => {
  const { user, profile, logout } = useAuth();
  const navigate = useNavigate();

  const [section, setSection] = useState<AdminSection>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [editingLesson, setEditingLesson] = useState<Lesson | null>(null);
  const [studioDirty, setStudioDirty] = useState(false);
  const [pendingSection, setPendingSection] = useState<AdminSection | null>(null);

  const [media, setMedia] = useState<MediaItem[]>([]);
  const [attempts, setAttempts] = useState<AssessmentAttempt[]>([]);
  const [certificates, setCertificates] = useState<CertificateRecord[]>([]);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [admins, setAdmins] = useState<AdminRecord[]>([]);

  const loadOperationalData = useCallback(async () => {
    const [m, att, c, msg, ntf, l, adm] = await Promise.all([
      fetchAllMedia().catch(() => []),
      fetchAllAttempts().catch(() => []),
      fetchAllCertificates().catch(() => []),
      fetchContactMessages().catch(() => []),
      fetchNotifications().catch(() => []),
      fetchActivityLogs().catch(() => []),
      fetchAdmins().catch(() => []),
    ]);
    setMedia(m);
    setAttempts(att);
    setCertificates(c);
    setMessages(msg);
    setNotifications(ntf);
    setLogs(l);
    setAdmins(adm);
  }, []);

  useEffect(() => {
    void loadOperationalData();
  }, [loadOperationalData]);

  const executeSectionSwitch = async (next: AdminSection) => {
    setSidebarOpen(false);
    setStudioDirty(false);
    if (next === 'logout') {
      await logout();
      navigate('/admin/login', { replace: true });
      return;
    }
    if (next !== 'editor') {
      setEditingLesson(null);
    }
    setSection(next);
  };

  const handleSelectSection = async (next: AdminSection) => {
    if (section === 'editor' && studioDirty && next !== 'editor') {
      setPendingSection(next);
      return;
    }
    await executeSectionSwitch(next);
  };

  const openTopicInStudio = (lesson: Lesson | null) => {
    setEditingLesson(lesson);
    setStudioDirty(false);
    setSection('editor');
  };

  const groups = Array.from(new Set(ADMIN_NAV_ITEMS.map((i) => i.group)));

  return (
    <div className="min-h-screen bg-[#020611] text-gray-100 flex">
      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 bg-black/70 z-40 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      {/* Responsive Sidebar */}
      <aside
        className={cn(
          'fixed lg:static inset-y-0 left-0 z-50 w-64 bg-[#060d1d] border-r border-white/10 flex flex-col transition-transform duration-200 shrink-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
      >
        <div className="p-5 border-b border-white/10 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <Shield className="w-7 h-7 text-cyber-cyan" />
            <div>
              <div className="text-sm font-black tracking-tight text-white">ISOSENTINEL</div>
              <div className="text-[10px] font-mono uppercase tracking-widest text-cyber-pink">Admin Console</div>
            </div>
          </Link>
          <button onClick={() => setSidebarOpen(false)} className="lg:hidden text-gray-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3.5 space-y-5">
          {groups.map((grp) => (
            <div key={grp}>
              <div className="text-[10px] font-mono uppercase tracking-widest text-gray-500 px-3 mb-1.5">{grp}</div>
              <div className="space-y-1">
                {ADMIN_NAV_ITEMS.filter((i) => i.group === grp).map((item) => (
                  <button
                    key={item.id}
                    onClick={() => void handleSelectSection(item.id)}
                    className={cn(
                      'w-full text-left px-3 py-2 rounded-xl text-xs font-semibold transition flex items-center justify-between',
                      section === item.id
                        ? 'bg-cyber-cyan text-cyber-bg font-bold shadow-[0_0_15px_rgba(0,242,255,0.2)]'
                        : item.id === 'logout'
                        ? 'text-red-400 hover:bg-red-500/10'
                        : 'text-gray-300 hover:bg-white/5 hover:text-white'
                    )}
                  >
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-white/10 text-xs">
          <div className="font-bold text-white truncate">{profile?.fullName || user?.displayName || 'Administrator'}</div>
          <div className="text-[11px] font-mono text-gray-400 truncate">{user?.email}</div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 border-b border-white/10 bg-[#040916]/85 backdrop-blur-md px-6 flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button onClick={() => setSidebarOpen(true)} className="lg:hidden p-2 rounded-lg bg-white/5 text-gray-300">
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-xs font-mono uppercase tracking-widest text-cyber-cyan">
              {ADMIN_NAV_ITEMS.find((i) => i.id === section)?.label}
            </span>
          </div>

          <Link
            to="/"
            className="px-3.5 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-gray-200 hover:border-cyber-cyan/40 flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Public Academy
          </Link>
        </header>

        <main className={cn('flex-1 p-5 md:p-7 w-full mx-auto', section === 'editor' ? 'max-w-[1600px]' : 'max-w-7xl')}>
          {section === 'overview' && (
            <AdminOverview
              attempts={attempts}
              certificates={certificates}
              messages={messages}
              media={media}
              logs={logs}
              onNavigate={(s) => void handleSelectSection(s)}
              onEditTopic={openTopicInStudio}
            />
          )}
          {section === 'categories' && <CategoriesManager />}
          {section === 'courses' && <CoursesManager />}
          {section === 'lessons' && <LessonsManager onEditLesson={openTopicInStudio} />}
          {section === 'editor' && (
            <NotesEditorWorkspace
              lesson={editingLesson}
              onDone={() => {
                setEditingLesson(null);
                setStudioDirty(false);
                setSection('lessons');
              }}
              onLessonChanged={(saved) => {
                setEditingLesson(saved);
                void loadOperationalData();
              }}
              onDirtyChange={setStudioDirty}
            />
          )}
          {section === 'documents' && <LibraryManager mode="documents" media={media} onReload={loadOperationalData} />}
          {section === 'media' && <LibraryManager mode="media" media={media} onReload={loadOperationalData} />}
          {section === 'videos' && <VideosManager />}
          {section === 'assessments' && <AssessmentsManager />}
          {section === 'progress' && <StudentProgressView attempts={attempts} />}
          {section === 'certificates' && <CertificatesManager certificates={certificates} onReload={loadOperationalData} />}
          {section === 'messages' && <ContactMessagesManager messages={messages} onReload={loadOperationalData} />}
          {section === 'notifications' && (
            <NotificationsManager notifications={notifications} onReload={loadOperationalData} />
          )}
          {section === 'logs' && <ActivityLogsView logs={logs} />}
          {section === 'site-settings' && <WebsiteSettingsManager />}
          {section === 'admin-settings' && <AdminSettingsManager admins={admins} onReload={loadOperationalData} />}
        </main>
      </div>

      {/* Unsaved Changes Navigation Guard */}
      {pendingSection && (
        <div className="fixed inset-0 z-[95] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#071022] border border-amber-500/30 rounded-2xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-base font-bold text-white">Unsaved Topic Changes</h3>
                <p className="text-xs text-gray-400 mt-1">
                  You have unsaved edits in Topic Studio. Stay to save your draft, or discard and switch sections.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingSection(null)}
                className="px-4 py-2 rounded-xl bg-white/5 text-xs font-semibold text-gray-200 hover:bg-white/10"
              >
                Stay in Studio
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = pendingSection;
                  setPendingSection(null);
                  void executeSectionSwitch(target);
                }}
                className="px-4 py-2 rounded-xl bg-red-500 text-white text-xs font-bold"
              >
                Discard &amp; Switch
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
