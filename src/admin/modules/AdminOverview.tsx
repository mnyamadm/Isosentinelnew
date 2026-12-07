import React, { useMemo } from 'react';
import {
  Activity,
  AlertCircle,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  FileEdit,
  FileText,
  FolderTree,
  Globe,
  HelpCircle,
  Image as ImageIcon,
  Layers,
  MessageSquare,
  PlusCircle,
  TrendingUp,
} from 'lucide-react';
import { useContent } from '../../context/ContentContext';
import {
  ActivityLog,
  AssessmentAttempt,
  CertificateRecord,
  ContactMessage,
  Lesson,
  MediaItem,
  formatDateTimeReadable,
} from '../../types/lms';
import { AdminSection } from '../AdminTypes';

interface OverviewProps {
  attempts: AssessmentAttempt[];
  certificates: CertificateRecord[];
  messages: ContactMessage[];
  media: MediaItem[];
  logs: ActivityLog[];
  onNavigate: (section: AdminSection) => void;
  onEditTopic?: (lesson: Lesson | null) => void;
}

function getWordLength(html?: string): number {
  if (!html) return 0;
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

export const AdminOverview = ({
  attempts,
  certificates,
  messages,
  media,
  logs,
  onNavigate,
  onEditTopic,
}: OverviewProps) => {
  const { categories, rawLessons, assessments } = useContent();

  const publishedTopics = useMemo(
    () => rawLessons.filter((l) => l.status === 'published'),
    [rawLessons]
  );

  const draftAndUnpublishedTopics = useMemo(
    () => rawLessons.filter((l) => l.status !== 'published'),
    [rawLessons]
  );

  const totalSubtopics = useMemo(
    () => rawLessons.reduce((sum, l) => sum + (l.subtopicCount || 0), 0),
    [rawLessons]
  );

  const recentlyUpdated = useMemo(
    () =>
      [...rawLessons]
        .sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime())
        .slice(0, 6),
    [rawLessons]
  );

  const recentlyPublished = useMemo(
    () =>
      [...publishedTopics]
        .sort(
          (a, b) =>
            new Date(b.publishedAt || b.updatedAt || 0).getTime() -
            new Date(a.publishedAt || a.updatedAt || 0).getTime()
        )
        .slice(0, 6),
    [publishedTopics]
  );

  const needsCompletion = useMemo(() => {
    const items: Array<{ lesson: Lesson; reason: string }> = [];
    for (const l of rawLessons) {
      const words = getWordLength(l.sanitizedContentHTML);
      if (l.status === 'draft') {
        items.push({ lesson: l, reason: words < 25 ? 'Draft · Needs content' : 'Draft · Ready for review' });
      } else if (l.status === 'unpublished') {
        items.push({ lesson: l, reason: 'Unpublished · Hidden from public' });
      } else if (words < 20 || !l.description?.trim()) {
        items.push({ lesson: l, reason: words < 20 ? 'Published · Sparse notes' : 'Published · Missing summary' });
      }
    }
    return items.slice(0, 6);
  }, [rawLessons]);

  const primaryStats = [
    {
      label: 'Total Topics',
      value: rawLessons.length,
      icon: FileText,
      tone: 'text-cyber-cyan bg-cyber-cyan/10',
      onClick: () => onNavigate('lessons'),
    },
    {
      label: 'Published Topics',
      value: publishedTopics.length,
      icon: Globe,
      tone: 'text-emerald-400 bg-emerald-500/10',
      onClick: () => onNavigate('lessons'),
    },
    {
      label: 'Draft & Unpublished',
      value: draftAndUnpublishedTopics.length,
      icon: FileEdit,
      tone: 'text-amber-400 bg-amber-500/10',
      onClick: () => onNavigate('lessons'),
    },
    {
      label: 'Total Subtopics',
      value: totalSubtopics,
      icon: Layers,
      tone: 'text-sky-400 bg-sky-500/10',
      onClick: () => onNavigate('lessons'),
    },
  ];

  const secondaryStats = [
    { label: 'Categories', value: categories.length, icon: FolderTree, section: 'categories' as AdminSection },
    { label: 'Media Assets', value: media.length, icon: ImageIcon, section: 'media' as AdminSection },
    { label: 'Assessments', value: assessments.length, icon: HelpCircle, section: 'assessments' as AdminSection },
    { label: 'Quiz Attempts', value: attempts.length, icon: TrendingUp, section: 'progress' as AdminSection },
    { label: 'Certificates', value: certificates.length, icon: Award, section: 'certificates' as AdminSection },
    {
      label: 'Unread Inbox',
      value: messages.filter((m) => m.status === 'unread').length,
      icon: MessageSquare,
      section: 'messages' as AdminSection,
    },
  ];

  const openTopic = (lesson: Lesson | null) => {
    if (onEditTopic) onEditTopic(lesson);
    else onNavigate('editor');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-white tracking-tight">Content Studio Overview</h1>
          <p className="text-xs text-gray-400 mt-1">
            Live MySQL metrics across topics, hierarchical subtopics, media vault, and public academy activity.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => openTopic(null)}
            className="px-4 py-2.5 rounded-xl bg-cyber-cyan text-cyber-bg text-xs font-bold flex items-center gap-1.5"
          >
            <PlusCircle className="w-4 h-4" /> New Topic in Studio
          </button>
          <button
            type="button"
            onClick={() => onNavigate('categories')}
            className="px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-xs font-semibold hover:border-cyber-cyan/40 flex items-center gap-1.5"
          >
            <FolderTree className="w-4 h-4 text-cyber-cyan" /> Manage Categories
          </button>
          <button
            type="button"
            onClick={() => onNavigate('media')}
            className="px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-xs font-semibold hover:border-cyber-cyan/40 flex items-center gap-1.5"
          >
            <ImageIcon className="w-4 h-4 text-amber-400" /> Media Library
          </button>
        </div>
      </div>

      {/* Primary Content Studio Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {primaryStats.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={s.onClick}
            className="p-5 rounded-2xl bg-[#071022] border border-white/10 hover:border-cyber-cyan/40 text-left transition group"
          >
            <div className="flex items-center justify-between mb-3">
              <div className={`p-2.5 rounded-xl ${s.tone}`}>
                <s.icon className="w-5 h-5" />
              </div>
              <span className="text-3xl font-bold font-mono tabular-nums text-white">{s.value}</span>
            </div>
            <div className="text-xs font-semibold text-gray-300">{s.label}</div>
          </button>
        ))}
      </div>

      {/* Compact Secondary Platform Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {secondaryStats.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => onNavigate(s.section)}
            className="p-3.5 rounded-xl bg-[#071022] border border-white/10 hover:border-white/25 text-left transition flex items-center justify-between gap-2"
          >
            <div className="min-w-0">
              <div className="text-[11px] text-gray-400 truncate">{s.label}</div>
              <div className="text-lg font-bold font-mono tabular-nums text-white mt-0.5">{s.value}</div>
            </div>
            <s.icon className="w-4 h-4 text-gray-400 shrink-0" />
          </button>
        ))}
      </div>

      {/* Content Queues Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recently Updated Topics */}
        <div className="rounded-2xl bg-[#071022] border border-white/10 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-cyber-cyan" /> Recently Updated Topics
            </h3>
            <button type="button" onClick={() => onNavigate('lessons')} className="text-xs text-cyber-cyan hover:underline">
              View All
            </button>
          </div>
          {recentlyUpdated.length === 0 ? (
            <p className="text-xs text-gray-500 py-8 text-center">No topics created yet.</p>
          ) : (
            <div className="space-y-2.5">
              {recentlyUpdated.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openTopic(item)}
                  className="w-full text-left p-3 rounded-xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/5 hover:border-cyber-cyan/30 transition flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{item.title}</div>
                    <div className="text-[11px] text-gray-400 mt-0.5">
                      {item.status} · {item.subtopicCount || 0} subtopics
                    </div>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-gray-400 shrink-0">
                    {formatDateTimeReadable(item.updatedAt)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Recently Published Topics */}
        <div className="rounded-2xl bg-[#071022] border border-white/10 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Recently Published Topics
            </h3>
            <button type="button" onClick={() => onNavigate('lessons')} className="text-xs text-cyber-cyan hover:underline">
              Manage Live
            </button>
          </div>
          {recentlyPublished.length === 0 ? (
            <p className="text-xs text-gray-500 py-8 text-center">No published topics yet.</p>
          ) : (
            <div className="space-y-2.5">
              {recentlyPublished.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openTopic(item)}
                  className="w-full text-left p-3 rounded-xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/5 hover:border-emerald-500/30 transition flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{item.title}</div>
                    <div className="text-[11px] text-gray-400 mt-0.5">
                      {item.difficulty || 'Beginner'} · {item.estimatedDuration || '15 min'}
                    </div>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-emerald-300 shrink-0">
                    {formatDateTimeReadable(item.publishedAt || item.updatedAt)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Content Requiring Completion */}
        <div className="rounded-2xl bg-[#071022] border border-white/10 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-400" /> Content Requiring Completion
            </h3>
            <button type="button" onClick={() => openTopic(null)} className="text-xs text-cyber-cyan hover:underline">
              + Create Topic
            </button>
          </div>
          {needsCompletion.length === 0 ? (
            <div className="py-8 text-center text-xs text-gray-400">
              All topics are published with complete summaries and content.
            </div>
          ) : (
            <div className="space-y-2.5">
              {needsCompletion.map(({ lesson, reason }) => (
                <button
                  key={lesson.id}
                  type="button"
                  onClick={() => openTopic(lesson)}
                  className="w-full text-left p-3 rounded-xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/5 hover:border-amber-400/30 transition flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{lesson.title}</div>
                    <div className="text-[11px] text-amber-300 mt-0.5">{reason}</div>
                  </div>
                  <span className="text-xs font-semibold text-cyber-cyan shrink-0">Edit &rarr;</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Recent Administrator Activity */}
        <div className="rounded-2xl bg-[#071022] border border-white/10 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-sky-400" /> Recent Administrator Activity
            </h3>
            <button type="button" onClick={() => onNavigate('logs')} className="text-xs text-cyber-cyan hover:underline">
              Full Audit Log
            </button>
          </div>
          {logs.length === 0 ? (
            <p className="text-xs text-gray-500 py-8 text-center">No administrative events recorded yet.</p>
          ) : (
            <div className="space-y-2.5">
              {logs.slice(0, 6).map((log) => (
                <div key={log.id} className="p-3 rounded-xl bg-white/[0.03] border border-white/5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white">{log.action}</div>
                    <div className="text-[11px] text-gray-400 mt-0.5 truncate">{log.details}</div>
                  </div>
                  <span className="text-[10px] font-mono tabular-nums text-gray-500 shrink-0">
                    {formatDateTimeReadable(log.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
