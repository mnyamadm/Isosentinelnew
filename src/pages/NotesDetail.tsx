import React, { useEffect, useMemo, useState } from 'react';
import { useParams, Link, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Share2,
  Printer,
  Info,
  Check,
  Copy,
  Facebook,
  Send,
  MessageCircle,
  Paperclip,
  BookOpen,
  FileText,
  Layers,
} from 'lucide-react';
import { triggerCyberCelebration } from '@/src/lib/celebration';
import { markNoteComplete } from '@/src/lib/progress';
import { useContent } from '@/src/context/ContentContext';
import { Assessment } from '@/src/components/Assessment';
import { SafeRichContent, extractHeadingsFromHtml } from '@/src/editor/SafeRichContent';
import { fetchLessonById } from '@/src/services/lmsService';
import { Lesson, Subtopic, formatBytes, formatDateTimeReadable } from '@/src/types/lms';
import { cn } from '@/src/lib/utils';

interface FlatSubNode {
  subtopic: Subtopic;
  depth: number;
}

function flattenSubtopicTree(items: Subtopic[]): FlatSubNode[] {
  const byParent = new Map<string | null, Subtopic[]>();
  for (const s of items) {
    const key = s.parentSubtopicId || null;
    const arr = byParent.get(key) || [];
    arr.push(s);
    byParent.set(key, arr);
  }
  for (const arr of byParent.values()) {
    arr.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  }

  const visited = new Set<string>();
  const result: FlatSubNode[] = [];
  const walk = (parentId: string | null, depth: number) => {
    const children = byParent.get(parentId) || [];
    for (const child of children) {
      if (visited.has(child.id)) continue;
      visited.add(child.id);
      result.push({ subtopic: child, depth });
      walk(child.id, depth + 1);
    }
  };
  walk(null, 0);
  return result;
}

export const NotesDetail = () => {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeSubParam = searchParams.get('subtopic') || '';

  const { rawLessons, assessments, isLoading } = useContent();
  const [fullLesson, setFullLesson] = useState<Lesson | null>(null);
  const [fetchingDirect, setFetchingDirect] = useState(false);

  const cachedLesson = useMemo(
    () => rawLessons.find((l) => (l.id === id || l.slug === id) && l.status === 'published'),
    [rawLessons, id]
  );

  // Always fetch full topic with published hierarchical subtopics from the backend database
  useEffect(() => {
    if (!id) return;
    let active = true;
    setFetchingDirect(true);
    fetchLessonById(id)
      .then((res) => {
        if (active && res.status === 'published') setFullLesson(res);
      })
      .catch(() => {
        if (active) setFullLesson(null);
      })
      .finally(() => {
        if (active) setFetchingDirect(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  const effectiveLesson = fullLesson || cachedLesson;
  const publishedSubtopics = useMemo(
    () => (effectiveLesson?.subtopics || []).filter((s) => s.status === 'published'),
    [effectiveLesson?.subtopics]
  );
  const flatSubtopics = useMemo(() => flattenSubtopicTree(publishedSubtopics), [publishedSubtopics]);

  const activeSubtopic = useMemo(() => {
    if (!activeSubParam) return null;
    return (
      publishedSubtopics.find((s) => s.id === activeSubParam || s.slug === activeSubParam) || null
    );
  }, [activeSubParam, publishedSubtopics]);

  const linkedAssessment = assessments.find(
    (a) => a.status === 'published' && a.lessonId === effectiveLesson?.id
  );

  const relatedTopics = useMemo(() => {
    const ids = effectiveLesson?.relatedLessonIds || [];
    if (ids.length === 0) return [];
    return rawLessons.filter((l) => l.status === 'published' && ids.includes(l.id));
  }, [effectiveLesson?.relatedLessonIds, rawLessons]);

  const [showShare, setShowShare] = useState(false);
  const [copied, setCopied] = useState(false);

  const activeHtml = activeSubtopic
    ? activeSubtopic.sanitizedContentHTML || ''
    : effectiveLesson?.sanitizedContentHTML || '';

  const headings = useMemo(() => extractHeadingsFromHtml(activeHtml), [activeHtml]);

  const activeAttachments = activeSubtopic
    ? activeSubtopic.attachments || []
    : effectiveLesson?.attachments || [];

  // Previous / Next navigation across subtopics or adjacent lessons
  const publishedLessons = useMemo(() => rawLessons.filter((l) => l.status === 'published'), [rawLessons]);
  const currentIdx = publishedLessons.findIndex((l) => l.id === effectiveLesson?.id);
  const prevLesson = currentIdx > 0 ? publishedLessons[currentIdx - 1] : null;
  const nextLesson =
    currentIdx >= 0 && currentIdx < publishedLessons.length - 1
      ? publishedLessons[currentIdx + 1]
      : null;

  const activeSubIdx = activeSubtopic
    ? flatSubtopics.findIndex((n) => n.subtopic.id === activeSubtopic.id)
    : -1;
  const prevSub =
    activeSubIdx > 0
      ? flatSubtopics[activeSubIdx - 1].subtopic
      : activeSubIdx === 0
      ? 'overview'
      : null;
  const nextSub =
    activeSubIdx === -1 && flatSubtopics.length > 0
      ? flatSubtopics[0].subtopic
      : activeSubIdx >= 0 && activeSubIdx < flatSubtopics.length - 1
      ? flatSubtopics[activeSubIdx + 1].subtopic
      : null;

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    if (effectiveLesson) {
      cleanup = triggerCyberCelebration();
      void markNoteComplete(effectiveLesson.id);
    }
    return () => cleanup?.();
  }, [effectiveLesson?.id]);

  if (!effectiveLesson && (isLoading || fetchingDirect)) {
    return (
      <div className="pt-32 pb-20 container mx-auto px-6 text-center min-h-[70vh] flex flex-col items-center justify-center">
        <p className="text-xs font-mono uppercase tracking-widest text-gray-500">Loading Module...</p>
      </div>
    );
  }

  if (!effectiveLesson) {
    return (
      <div className="pt-32 pb-20 container mx-auto px-6 text-center min-h-[70vh] flex flex-col items-center justify-center">
        <h1 className="text-2xl font-bold text-white mb-2">Topic Not Found</h1>
        <p className="text-sm text-gray-400 mb-6">This module may still be a draft or has been unpublished.</p>
        <Link to="/notes" className="px-6 py-3 rounded-xl bg-cyber-cyan text-cyber-bg font-bold text-xs uppercase tracking-widest">
          Back to Learning Portal
        </Link>
      </div>
    );
  }

  const handlePrint = () => window.print();

  const copyToClipboard = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const shareLinks = {
    whatsapp: `https://wa.me/?text=${encodeURIComponent(`${effectiveLesson.title} - ISOSENTINEL: ${window.location.href}`)}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(window.location.href)}`,
    telegram: `https://t.me/share/url?url=${encodeURIComponent(window.location.href)}&text=${encodeURIComponent(effectiveLesson.title)}`,
  };

  const selectSection = (sub: Subtopic | null) => {
    if (!sub) {
      setSearchParams({});
    } else {
      setSearchParams({ subtopic: sub.slug || sub.id });
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="pt-32 pb-20 container mx-auto px-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Left Sticky Sidebar: Topic Hierarchy + Section Headings + PDF */}
        <aside className="lg:col-span-3 space-y-5 lg:sticky lg:top-28 h-fit no-print">
          {/* Topic Outline (Subtopics + Nested Subtopics) */}
          <div className="glass rounded-xl p-5 border-white/10 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-cyber-cyan uppercase tracking-widest flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" /> Topic Outline
              </h4>
              {flatSubtopics.length > 0 && (
                <span className="text-[11px] font-mono text-gray-500">{flatSubtopics.length + 1} parts</span>
              )}
            </div>

            <nav className="space-y-1">
              <button
                type="button"
                onClick={() => selectSection(null)}
                className={cn(
                  'w-full text-left px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition',
                  !activeSubtopic
                    ? 'bg-cyber-cyan/15 text-cyber-cyan border border-cyber-cyan/30'
                    : 'text-gray-300 hover:bg-white/5 hover:text-white'
                )}
              >
                <BookOpen className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Overview: {effectiveLesson.title}</span>
              </button>

              {flatSubtopics.map(({ subtopic, depth }) => {
                const isSelected = activeSubtopic?.id === subtopic.id;
                return (
                  <button
                    key={subtopic.id}
                    type="button"
                    onClick={() => selectSection(subtopic)}
                    style={{ paddingLeft: `${12 + depth * 12}px` }}
                    className={cn(
                      'w-full text-left pr-3 py-2 rounded-lg text-xs flex items-center gap-2 transition',
                      isSelected
                        ? 'bg-cyber-cyan/15 text-cyber-cyan font-semibold border border-cyber-cyan/30'
                        : 'text-gray-400 hover:bg-white/5 hover:text-white'
                    )}
                  >
                    <FileText className="w-3 h-3 shrink-0" />
                    <span className="truncate">{subtopic.title}</span>
                  </button>
                );
              })}
            </nav>

            {headings.length > 0 && (
              <div className="pt-4 border-t border-white/10">
                <div className="text-[10px] font-mono uppercase tracking-widest text-gray-500 mb-2.5">On This Page</div>
                <nav className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                  {headings.map((h) => (
                    <a
                      key={h.id}
                      href={`#${h.id}`}
                      style={{ paddingLeft: `${(h.level - 1) * 10}px` }}
                      className="block text-xs text-gray-400 hover:text-cyber-cyan transition truncate py-0.5"
                    >
                      {h.text}
                    </a>
                  ))}
                </nav>
              </div>
            )}

            <div className="pt-4 border-t border-white/10">
              <button
                onClick={handlePrint}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-cyber-cyan/10 border border-cyber-cyan/20 rounded-lg text-xs font-bold text-cyber-cyan hover:bg-cyber-cyan hover:text-cyber-bg transition-all"
              >
                <Download className="w-4 h-4" /> Print as PDF
              </button>
            </div>
          </div>
        </aside>

        {/* Main Educational Content Area */}
        <main className="lg:col-span-9 print:col-span-12 min-w-0">
          <Link to="/notes" className="inline-flex items-center gap-2 text-gray-400 hover:text-cyber-cyan transition-colors mb-6 text-sm group no-print">
            <ChevronLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" /> Back to Learning Portal
          </Link>

          <header className="mb-10">
            <div className="text-xs font-mono text-gray-400 mb-3 no-print">
              {effectiveLesson.difficulty || 'Beginner'} · {effectiveLesson.estimatedDuration || '15 min'}
              {activeSubtopic ? ` · Subtopic: ${activeSubtopic.title}` : ''}
            </div>

            <h1 className="text-3xl md:text-5xl font-black mb-4 text-white tracking-tight">
              {activeSubtopic ? activeSubtopic.title : effectiveLesson.title}
            </h1>

            {activeSubtopic ? (
              activeSubtopic.description && <p className="text-gray-400 text-lg mb-6">{activeSubtopic.description}</p>
            ) : (
              effectiveLesson.subtitle && <p className="text-gray-400 text-lg mb-6">{effectiveLesson.subtitle}</p>
            )}

            {effectiveLesson.coverImage && !activeSubtopic && (
              <div className="mb-6 rounded-2xl overflow-hidden border border-white/10 bg-black/40 max-h-80">
                <img src={effectiveLesson.coverImage} alt={effectiveLesson.title} className="w-full h-full object-cover" />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-white/10 print:mb-8">
              <div className="flex items-center gap-2 text-xs sm:text-sm text-gray-400 font-mono">
                <Info className="w-4 h-4 text-cyber-cyan shrink-0" />
                Last updated: {formatDateTimeReadable(activeSubtopic?.updatedAt || effectiveLesson.updatedAt || effectiveLesson.publishedAt)}
              </div>

              <div className="flex gap-3 relative no-print">
                <div className="relative">
                  <button
                    onClick={() => setShowShare(!showShare)}
                    className="p-2.5 rounded-lg bg-white/5 border border-white/10 text-gray-400 hover:text-cyber-cyan hover:border-cyber-cyan/30 transition-all flex items-center gap-2"
                  >
                    <Share2 className="w-4 h-4" />
                    <span className="hidden sm:inline text-xs font-bold">Share</span>
                  </button>

                  <AnimatePresence>
                    {showShare && (
                      <>
                        <div className="fixed inset-0 z-40" onClick={() => setShowShare(false)} />
                        <motion.div
                          initial={{ opacity: 0, y: 10, scale: 0.95 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 10, scale: 0.95 }}
                          className="absolute right-0 top-full mt-2 w-56 glass border-white/10 rounded-xl overflow-hidden shadow-2xl z-50 p-2"
                        >
                          <a href={shareLinks.whatsapp} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-white/5 text-sm text-gray-300 hover:text-white">
                            <MessageCircle className="w-4 h-4 text-[#25D366]" /> WhatsApp
                          </a>
                          <a href={shareLinks.facebook} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-white/5 text-sm text-gray-300 hover:text-white">
                            <Facebook className="w-4 h-4 text-[#1877F2]" /> Facebook
                          </a>
                          <a href={shareLinks.telegram} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-white/5 text-sm text-gray-300 hover:text-white">
                            <Send className="w-4 h-4 text-[#0088cc]" /> Telegram
                          </a>
                          <button onClick={copyToClipboard} className="w-full flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-white/5 text-sm text-gray-300 hover:text-white">
                            {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4 text-cyber-cyan" />}
                            {copied ? 'Copied Link' : 'Copy Link'}
                          </button>
                        </motion.div>
                      </>
                    )}
                  </AnimatePresence>
                </div>

                <button
                  onClick={handlePrint}
                  className="p-2.5 rounded-lg bg-white/5 border border-white/10 text-gray-400 hover:text-cyber-cyan hover:border-cyber-cyan/30 transition-all"
                  title="Print as PDF"
                >
                  <Printer className="w-4 h-4" />
                </button>
              </div>
            </div>
          </header>

          {/* Topic Introduction (Rich Text) */}
          {!activeSubtopic && effectiveLesson.introHTML && effectiveLesson.introHTML.replace(/<[^>]+>/g, '').trim() && (
            <div className="mb-10 rounded-2xl border border-cyber-cyan/25 bg-cyber-cyan/5 p-6">
              <SafeRichContent html={effectiveLesson.introHTML} />
            </div>
          )}

          {/* Main Safe Rich Content */}
          <article className="mb-12">
            <SafeRichContent html={activeHtml} />
          </article>

          {/* Subtopic Quick Index if on Overview and Subtopics exist */}
          {!activeSubtopic && flatSubtopics.length > 0 && (
            <div className="mb-12 rounded-2xl glass border border-white/10 p-6 no-print">
              <h4 className="text-xs font-bold uppercase tracking-widest text-cyber-cyan mb-4">Subtopics in this Module</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {flatSubtopics.map(({ subtopic, depth }) => (
                  <button
                    key={subtopic.id}
                    type="button"
                    onClick={() => selectSection(subtopic)}
                    className="text-left p-4 rounded-xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/10 hover:border-cyber-cyan/40 transition flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">
                        {depth > 0 ? '↳ ' : ''}
                        {subtopic.title}
                      </div>
                      {subtopic.description && (
                        <div className="text-[11px] text-gray-400 line-clamp-1 mt-0.5">{subtopic.description}</div>
                      )}
                    </div>
                    <ChevronRight className="w-4 h-4 text-cyber-cyan shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Downloadable Attachments */}
          {activeAttachments.length > 0 && (
            <div className="mb-12 glass border border-white/10 rounded-2xl p-6 no-print">
              <h4 className="text-xs font-bold uppercase tracking-widest text-cyber-cyan mb-4 flex items-center gap-2">
                <Paperclip className="w-4 h-4" /> Downloadable Materials
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {activeAttachments.map((att) => (
                  <a
                    key={att.id}
                    href={att.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between p-3.5 rounded-xl bg-white/5 border border-white/10 hover:border-cyber-cyan/40 transition"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{att.name}</div>
                      <div className="text-[10px] font-mono text-gray-500">{formatBytes(att.size)}</div>
                    </div>
                    <Download className="w-4 h-4 text-cyber-cyan shrink-0" />
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Section Prev/Next within Subtopic Tree */}
          {flatSubtopics.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-12 no-print">
              {prevSub ? (
                <button
                  type="button"
                  onClick={() => selectSection(prevSub === 'overview' ? null : prevSub)}
                  className="p-4 rounded-xl bg-white/[0.03] border border-white/10 hover:border-cyber-cyan/40 text-left flex items-center gap-3 transition"
                >
                  <ChevronLeft className="w-4 h-4 text-cyber-cyan shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono uppercase text-gray-500">Previous Section</div>
                    <div className="text-xs font-bold text-white truncate">
                      {prevSub === 'overview' ? `Overview: ${effectiveLesson.title}` : prevSub.title}
                    </div>
                  </div>
                </button>
              ) : (
                <div />
              )}

              {nextSub && (
                <button
                  type="button"
                  onClick={() => selectSection(nextSub)}
                  className="p-4 rounded-xl bg-white/[0.03] border border-white/10 hover:border-cyber-cyan/40 text-right flex items-center justify-end gap-3 transition"
                >
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono uppercase text-gray-500">Next Section</div>
                    <div className="text-xs font-bold text-white truncate">{nextSub.title}</div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-cyber-cyan shrink-0" />
                </button>
              )}
            </div>
          )}

          {/* Knowledge Assessment Section */}
          {linkedAssessment && !activeSubtopic && (
            <Assessment
              assessmentId={linkedAssessment.id}
              topicTitle={effectiveLesson.title}
              lessonId={effectiveLesson.id}
            />
          )}

          {/* Related Topics */}
          {relatedTopics.length > 0 && (
            <div className="mt-12 mb-12 no-print">
              <h4 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-4">Related Topics</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {relatedTopics.map((rel) => (
                  <Link
                    key={rel.id}
                    to={`/notes/${rel.slug || rel.id}`}
                    className="p-4 rounded-xl glass border border-white/10 hover:border-cyber-cyan/40 transition block"
                  >
                    <div className="text-sm font-bold text-white">{rel.title}</div>
                    <div className="text-xs text-gray-400 line-clamp-1 mt-1">{rel.description || rel.subtitle}</div>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Tags Section */}
          {effectiveLesson.tags && effectiveLesson.tags.length > 0 && (
            <div className="mb-16 mt-10">
              <h4 className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-4">Topic Keywords</h4>
              <div className="flex flex-wrap gap-2">
                {effectiveLesson.tags.map((tag) => (
                  <span key={tag} className="text-xs font-mono text-gray-400">
                    #{tag}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Topic Track Footer Navigation */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 border-t border-white/10 pt-10 no-print">
            {prevLesson ? (
              <Link to={`/notes/${prevLesson.slug || prevLesson.id}`} className="p-6 rounded-2xl glass border-white/10 hover:border-cyber-cyan/30 transition-all flex items-center justify-between group">
                <div>
                  <div className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1">Previous Topic</div>
                  <div className="font-bold group-hover:text-cyber-cyan transition-colors">{prevLesson.title}</div>
                </div>
                <ChevronLeft className="w-5 h-5 text-gray-600 group-hover:-translate-x-1 transition-transform" />
              </Link>
            ) : (
              <div className="p-6 rounded-2xl glass border-white/5 opacity-50">
                <div className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1">Previous Topic</div>
                <div className="font-bold text-gray-500">Start of Curriculum</div>
              </div>
            )}

            {nextLesson ? (
              <Link to={`/notes/${nextLesson.slug || nextLesson.id}`} className="p-6 rounded-2xl glass border-white/10 hover:border-cyber-cyan/30 transition-all flex items-center justify-between group text-right">
                <ChevronRight className="w-5 h-5 text-gray-600 group-hover:translate-x-1 transition-transform" />
                <div>
                  <div className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1">Next Topic</div>
                  <div className="font-bold group-hover:text-cyber-cyan transition-colors">{nextLesson.title}</div>
                </div>
              </Link>
            ) : (
              <Link to="/quizzes" className="p-6 rounded-2xl glass border-white/10 hover:border-cyber-cyan/30 transition-all flex items-center justify-between group text-right">
                <ChevronRight className="w-5 h-5 text-gray-600 group-hover:translate-x-1 transition-transform" />
                <div>
                  <div className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1">Continue</div>
                  <div className="font-bold group-hover:text-cyber-cyan transition-colors">Explore Practice Labs</div>
                </div>
              </Link>
            )}
          </div>
        </main>
      </div>
    </div>
  );
};
