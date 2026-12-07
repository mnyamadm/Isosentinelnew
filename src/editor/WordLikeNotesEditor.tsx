import React, { useEffect, useState } from 'react';
import { Eye, FileText, Loader2, Paperclip, Save, Send, Sparkles, Trash2 } from 'lucide-react';
import { Category, Course, Lesson, LessonAttachment, PublishStatus, formatBytes, slugify } from '../types/lms';
import { saveLesson } from '../services/lmsService';
import { NOTE_TEMPLATES } from './editorTemplates';
import { RichContentEditor } from './RichContentEditor';
import { SafeRichContent } from './SafeRichContent';
import { cn } from '../lib/utils';

interface WordLikeNotesEditorProps {
  lesson?: Lesson | null;
  categories: Category[];
  courses: Course[];
  onSaved?: (saved: Lesson) => void;
  onCancel?: () => void;
}

const LESSON_ICONS = [
  'Terminal',
  'Shield',
  'Lock',
  'Network',
  'Cpu',
  'Scale',
  'Layout',
  'Globe',
  'FileText',
] as const;

export const WordLikeNotesEditor = ({
  lesson,
  categories,
  courses,
  onSaved,
  onCancel,
}: WordLikeNotesEditorProps) => {
  const [title, setTitle] = useState(lesson?.title || '');
  const [subtitle, setSubtitle] = useState(lesson?.subtitle || '');
  const [slug, setSlug] = useState(lesson?.slug || '');
  const [description, setDescription] = useState(lesson?.description || '');
  const [categoryId, setCategoryId] = useState(lesson?.categoryId || categories[0]?.id || '');
  const [courseId, setCourseId] = useState(lesson?.courseId || '');
  const [icon, setIcon] = useState(lesson?.icon || 'Terminal');
  const [estimatedDuration, setEstimatedDuration] = useState(lesson?.estimatedDuration || '30 mins');
  const [lessonOrder, setLessonOrder] = useState<number>(lesson?.lessonOrder ?? 0);
  const [tagsInput, setTagsInput] = useState((lesson?.tags || []).join(', '));
  const [attachments, setAttachments] = useState<LessonAttachment[]>(lesson?.attachments || []);
  const [status, setStatus] = useState<PublishStatus>(lesson?.status || 'draft');
  const [contentHtml, setContentHtml] = useState(
    lesson?.sanitizedContentHTML || '<h2>1. Module Introduction</h2><p>Start authoring your cybersecurity lesson notes here...</p>'
  );
  const [contentJson, setContentJson] = useState<Record<string, unknown>>(lesson?.contentJSON || {});

  const [previewMode, setPreviewMode] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!lesson) return;
    setTitle(lesson.title || '');
    setSubtitle(lesson.subtitle || '');
    setSlug(lesson.slug || '');
    setDescription(lesson.description || '');
    setCategoryId(lesson.categoryId || categories[0]?.id || '');
    setCourseId(lesson.courseId || '');
    setIcon(lesson.icon || 'Terminal');
    setEstimatedDuration(lesson.estimatedDuration || '30 mins');
    setLessonOrder(lesson.lessonOrder ?? 0);
    setTagsInput((lesson.tags || []).join(', '));
    setAttachments(lesson.attachments || []);
    setStatus(lesson.status || 'draft');
    setContentHtml(lesson.sanitizedContentHTML || '<p></p>');
    setContentJson(lesson.contentJSON || {});
  }, [lesson, categories]);

  const handleSave = async (targetStatus: PublishStatus) => {
    if (!title.trim()) {
      setFeedback({ type: 'err', text: 'Title is required before saving.' });
      return;
    }
    if (!categoryId) {
      setFeedback({ type: 'err', text: 'Please select a category first.' });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const tags = tagsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      const saved = await saveLesson(
        {
          id: lesson?.id,
          title: title.trim(),
          subtitle: subtitle.trim(),
          slug: slug.trim() || slugify(title),
          description: description.trim() || subtitle.trim() || `${title.trim()} curriculum module.`,
          categoryId,
          courseId: courseId || '',
          icon,
          estimatedDuration,
          lessonOrder: Number(lessonOrder) || 0,
          tags,
          attachments,
          contentJSON: contentJson,
          sanitizedContentHTML: contentHtml,
          status: targetStatus,
        },
        !lesson?.id
      );

      setStatus(targetStatus);
      setFeedback({
        type: 'ok',
        text: targetStatus === 'published' ? 'Published live to the academy.' : 'Draft saved to MySQL database.',
      });
      onSaved?.(saved);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save lesson.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 glass border border-white/10 rounded-2xl p-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-cyber-cyan/10 text-cyber-cyan border border-cyber-cyan/20">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">{lesson ? `Editing: ${lesson.title}` : 'Topic Content Editor'}</h2>
            <p className="text-xs text-gray-400">Rich structured cybersecurity authoring</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowTemplates(!showTemplates)}
            className="px-3.5 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-gray-200 hover:border-cyber-cyan/40 flex items-center gap-1.5"
          >
            <Sparkles className="w-4 h-4 text-cyber-pink" /> Templates
          </button>

          <button
            type="button"
            onClick={() => setPreviewMode(!previewMode)}
            className={cn(
              'px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition',
              previewMode
                ? 'bg-cyber-cyan text-cyber-bg border-cyber-cyan'
                : 'bg-white/5 border-white/10 text-gray-200 hover:border-white/30'
            )}
          >
            <Eye className="w-4 h-4" /> {previewMode ? 'Back to Editor' : 'Preview'}
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave('draft')}
            className="px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-white hover:bg-white/10 flex items-center gap-1.5 disabled:opacity-50"
          >
            <Save className="w-4 h-4 text-yellow-400" /> Save Draft
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave('published')}
            className="px-4 py-2 rounded-xl bg-cyber-cyan text-cyber-bg text-xs font-black flex items-center gap-1.5 disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            {status === 'published' ? 'Update Published' : 'Publish'}
          </button>

          {onCancel && (
            <button type="button" onClick={onCancel} className="px-3 py-2 rounded-xl text-xs text-gray-400 hover:text-white">
              Close
            </button>
          )}
        </div>
      </div>

      {showTemplates && (
        <div className="glass border border-cyber-cyan/30 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">Insert Structured Lesson Template</h3>
            <button type="button" onClick={() => setShowTemplates(false)} className="text-xs text-gray-400 hover:text-white">
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {NOTE_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  setContentHtml(tpl.html);
                  setShowTemplates(false);
                }}
                className="p-3 rounded-xl bg-white/5 border border-white/10 hover:border-cyber-cyan/50 text-left transition"
              >
                <span className="text-[10px] font-mono text-cyber-cyan uppercase">{tpl.category}</span>
                <div className="text-xs font-bold text-white mt-1 line-clamp-1">{tpl.name}</div>
                <p className="text-[11px] text-gray-400 mt-1 line-clamp-2">{tpl.description}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={cn(
            'p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between',
            feedback.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-red-500/10 border-red-500/30 text-red-300'
          )}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-[10px] uppercase opacity-70 hover:opacity-100">
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 glass border border-white/10 rounded-2xl p-5">
        <div className="md:col-span-2">
          <label className="block text-[10px] font-mono uppercase tracking-widest text-gray-400 mb-1">Topic Title *</label>
          <input
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (!lesson) setSlug(slugify(e.target.value));
            }}
            placeholder="Enter topic title..."
            className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:border-cyber-cyan outline-none"
          />
        </div>
        <div>
          <label className="block text-[10px] font-mono uppercase tracking-widest text-gray-400 mb-1">Category *</label>
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:border-cyber-cyan outline-none"
          >
            <option value="">Select Category</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id} className="bg-cyber-bg">
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-mono uppercase tracking-widest text-gray-400 mb-1">Course</label>
          <select
            value={courseId}
            onChange={(e) => setCourseId(e.target.value)}
            className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:border-cyber-cyan outline-none"
          >
            <option value="">Standalone Topic</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id} className="bg-cyber-bg">
                {c.title}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-mono uppercase tracking-widest text-gray-400 mb-1">Subtitle</label>
          <input
            type="text"
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white focus:border-cyber-cyan outline-none"
          />
        </div>
        <div>
          <label className="block text-[10px] font-mono uppercase tracking-widest text-gray-400 mb-1">Slug</label>
          <input
            type="text"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs font-mono text-gray-300 focus:border-cyber-cyan outline-none"
          />
        </div>
        <div>
          <label className="block text-[10px] font-mono uppercase tracking-widest text-gray-400 mb-1">Icon &amp; Reading Time</label>
          <div className="flex gap-2">
            <select
              value={icon}
              onChange={(e) => setIcon(e.target.value)}
              className="bg-black/40 border border-white/10 rounded-xl px-2.5 py-2 text-xs text-white outline-none"
            >
              {LESSON_ICONS.map((ic) => (
                <option key={ic} value={ic} className="bg-cyber-bg">
                  {ic}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={estimatedDuration}
              onChange={(e) => setEstimatedDuration(e.target.value)}
              className="w-full bg-black/40 border border-white/10 rounded-xl px-2.5 py-2 text-xs text-white outline-none"
            />
          </div>
        </div>
        <div>
          <label className="block text-[10px] font-mono uppercase tracking-widest text-gray-400 mb-1">Tags</label>
          <input
            type="text"
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white outline-none"
          />
        </div>
        <div className="md:col-span-2 lg:col-span-4">
          <label className="block text-[10px] font-mono uppercase tracking-widest text-gray-400 mb-1">Summary Description</label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white outline-none"
          />
        </div>
      </div>

      {previewMode ? (
        <div className="glass border border-white/10 rounded-3xl p-8 md:p-12">
          <div className="mb-8 pb-6 border-b border-white/10">
            <span className="text-[11px] font-mono uppercase text-cyber-cyan">Preview ({status})</span>
            <h1 className="text-3xl md:text-5xl font-black text-white mt-2">{title || 'Untitled Topic'}</h1>
            {subtitle && <p className="text-gray-400 mt-2">{subtitle}</p>}
          </div>
          <SafeRichContent html={contentHtml} />
        </div>
      ) : (
        <RichContentEditor
          html={contentHtml}
          onChange={(html, json) => {
            setContentHtml(html);
            setContentJson(json);
          }}
          onAttachmentUploaded={(item) =>
            setAttachments((prev) => [
              ...prev,
              {
                id: item.id,
                name: item.originalName || item.fileName,
                url: item.downloadURL,
                storagePath: item.storagePath,
                mimeType: item.mimeType,
                size: item.size,
              },
            ])
          }
        />
      )}

      {attachments.length > 0 && (
        <div className="glass border border-white/10 rounded-2xl p-5">
          <h4 className="text-xs font-bold uppercase tracking-widest text-gray-300 mb-3 flex items-center gap-2">
            <Paperclip className="w-3.5 h-3.5 text-cyber-pink" /> Attachments ({attachments.length})
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {attachments.map((att) => (
              <div key={att.id} className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/10">
                <div className="min-w-0">
                  <a href={att.url} target="_blank" rel="noopener noreferrer" className="text-xs font-bold text-white hover:text-cyber-cyan truncate block">
                    {att.name}
                  </a>
                  <span className="text-[10px] font-mono text-gray-500">{formatBytes(att.size)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                  className="p-1.5 text-gray-400 hover:text-red-400"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
