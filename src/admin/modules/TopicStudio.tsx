import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  FolderInput,
  Globe,
  GripVertical,
  HelpCircle,
  History,
  Image as ImageIcon,
  Layers,
  Layout,
  Loader2,
  Lock,
  Network,
  Paperclip,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Scale,
  Send,
  Shield,
  Sparkles,
  Terminal,
  Trash2,
  Upload,
  Video,
  X,
  Cpu,
} from 'lucide-react';
import {
  Category,
  ContentVersion,
  Course,
  DifficultyLevel,
  Lesson,
  LessonAttachment,
  MediaItem,
  PublishStatus,
  Subtopic,
  estimateReadingTime,
  formatBytes,
  formatDateTimeReadable,
  slugify,
} from '../../types/lms';
import {
  createSubtopic,
  deleteLessonRecord,
  deleteSubtopic,
  duplicateLesson,
  duplicateSubtopic,
  fetchContentVersions,
  fetchSubtopics,
  moveSubtopic,
  reorderSubtopics,
  restoreContentVersion,
  saveLesson,
  updateSubtopic,
  uploadFileToStorage,
} from '../../services/lmsService';
import { RichContentEditor } from '../../editor/RichContentEditor';
import { SafeRichContent } from '../../editor/SafeRichContent';
import { NOTE_TEMPLATES } from '../../editor/editorTemplates';
import { MediaPickerModal } from './MediaPickerModal';
import { cn } from '../../lib/utils';

const TOPIC_ICONS = [
  'BookOpen',
  'Video',
  'HelpCircle',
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

const ICON_COMPONENTS: Record<string, React.ComponentType<{ className?: string }>> = {
  BookOpen,
  Video,
  HelpCircle,
  Terminal,
  Shield,
  Lock,
  Network,
  Cpu,
  Scale,
  Layout,
  Globe,
  FileText,
};

const DIFFICULTIES: DifficultyLevel[] = ['Beginner', 'Intermediate', 'Advanced', 'Expert'];

interface TreeNode {
  item: Subtopic;
  children: TreeNode[];
  depth: number;
}

function buildSubtopicTree(items: Subtopic[]): TreeNode[] {
  const byParent = new Map<string | null, Subtopic[]>();
  for (const item of items) {
    const key = item.parentSubtopicId || null;
    const list = byParent.get(key) || [];
    list.push(item);
    byParent.set(key, list);
  }
  for (const list of byParent.values()) {
    list.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  }

  const visited = new Set<string>();
  const attach = (parentId: string | null, depth: number): TreeNode[] => {
    const list = byParent.get(parentId) || [];
    return list
      .filter((s) => !visited.has(s.id))
      .map((s) => {
        visited.add(s.id);
        return { item: s, children: attach(s.id, depth + 1), depth };
      });
  };

  const roots = attach(null, 0);
  for (const item of items) {
    if (!visited.has(item.id)) {
      visited.add(item.id);
      roots.push({ item, children: attach(item.id, 1), depth: 0 });
    }
  }
  return roots;
}

export interface TopicStudioProps {
  lesson: Lesson | null;
  allLessons: Lesson[];
  categories: Category[];
  courses: Course[];
  onDone: () => void;
  onLessonChanged?: (saved: Lesson) => void;
  onDirtyChange?: (dirty: boolean) => void;
}

export const TopicStudio = ({
  lesson,
  allLessons,
  categories,
  courses,
  onDone,
  onLessonChanged,
  onDirtyChange,
}: TopicStudioProps) => {
  // Active persisted parent topic record
  const [persistedLesson, setPersistedLesson] = useState<Lesson | null>(lesson);
  const [activeNode, setActiveNode] = useState<'topic' | string>('topic');

  // Topic metadata & content state (title MUST stay empty for new topics unless admin types it)
  const [title, setTitle] = useState(lesson?.title || '');
  const [subtitle, setSubtitle] = useState(lesson?.subtitle || '');
  const [slug, setSlug] = useState(lesson?.slug || '');
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(Boolean(lesson?.id));
  const [description, setDescription] = useState(lesson?.description || '');
  const [introHtml, setIntroHtml] = useState(lesson?.introHTML || '<p></p>');
  const [showIntroEditor, setShowIntroEditor] = useState(Boolean(lesson?.introHTML && lesson.introHTML.replace(/<[^>]+>/g, '').trim()));
  const [coverImage, setCoverImage] = useState(lesson?.coverImage || '');
  const [categoryId, setCategoryId] = useState(lesson?.categoryId || categories[0]?.id || '');
  const [courseId, setCourseId] = useState(lesson?.courseId || '');
  const [icon, setIcon] = useState(lesson?.icon || 'Shield');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(lesson?.difficulty || 'Beginner');
  const [estimatedDuration, setEstimatedDuration] = useState(lesson?.estimatedDuration || '15 min read');
  const [tags, setTags] = useState<string[]>(lesson?.tags || []);
  const [tagDraft, setTagDraft] = useState('');
  const [seoDescription, setSeoDescription] = useState(lesson?.seoDescription || '');
  const [relatedLessonIds, setRelatedLessonIds] = useState<string[]>(lesson?.relatedLessonIds || []);
  const [relatedSearch, setRelatedSearch] = useState('');
  const [attachments, setAttachments] = useState<LessonAttachment[]>(lesson?.attachments || []);
  const [contentHtml, setContentHtml] = useState(lesson?.sanitizedContentHTML || '<p></p>');
  const [contentJson, setContentJson] = useState<Record<string, unknown>>(lesson?.contentJSON || {});
  const [status, setStatus] = useState<PublishStatus>(lesson?.status || 'draft');
  const [updatedAt, setUpdatedAt] = useState<string | undefined>(lesson?.updatedAt);

  // Subtopics & tree state
  const [subtopics, setSubtopics] = useState<Subtopic[]>([]);
  const [loadingSubtopics, setLoadingSubtopics] = useState(false);
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [draggedSubId, setDraggedSubId] = useState<string | null>(null);

  // Active subtopic buffer
  const [subTitle, setSubTitle] = useState('');
  const [subSlug, setSubSlug] = useState('');
  const [subDescription, setSubDescription] = useState('');
  const [subIcon, setSubIcon] = useState('FileText');
  const [subParentId, setSubParentId] = useState<string>('');
  const [subStatus, setSubStatus] = useState<PublishStatus>('draft');
  const [subContentHtml, setSubContentHtml] = useState('<p></p>');
  const [subContentJson, setSubContentJson] = useState<Record<string, unknown>>({});
  const [subAttachments, setSubAttachments] = useState<LessonAttachment[]>([]);
  const [subUpdatedAt, setSubUpdatedAt] = useState<string | undefined>(undefined);

  // Save & Studio UI state
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [autoSaveState, setAutoSaveState] = useState<'idle' | 'unsaved' | 'saving' | 'saved' | 'error'>('idle');
  const [lastSavedText, setLastSavedText] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [previewMode, setPreviewMode] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [showVersionModal, setShowVersionModal] = useState(false);
  const [versions, setVersions] = useState<ContentVersion[]>([]);
  const [loadingVersions, setLoadingVersions] = useState(false);
  const [compareVersion, setCompareVersion] = useState<ContentVersion | null>(null);

  // Confirmation & action modals
  const [confirmDeleteTopic, setConfirmDeleteTopic] = useState(false);
  const [confirmDeleteSub, setConfirmDeleteSub] = useState<Subtopic | null>(null);
  const [moveSubModal, setMoveSubModal] = useState<Subtopic | null>(null);
  const [moveTargetTopicId, setMoveTargetTopicId] = useState('');
  const [confirmLeaveModal, setConfirmLeaveModal] = useState(false);

  // Media Picker Modal state
  const [mediaPicker, setMediaPicker] = useState<{
    open: boolean;
    acceptKind: 'image' | 'video' | 'document' | 'all';
    onPick: ((item: MediaItem) => void) | null;
  }>({ open: false, acceptKind: 'image', onPick: null });

  const coverUploadRef = useRef<HTMLInputElement>(null);
  const [coverUploading, setCoverUploading] = useState(false);

  const loadTopicSubtopics = useCallback(async (lessonId: string) => {
    setLoadingSubtopics(true);
    try {
      const list = await fetchSubtopics(lessonId);
      setSubtopics(list);
    } catch {
      setSubtopics([]);
    } finally {
      setLoadingSubtopics(false);
    }
  }, []);

  // Re-initialize only when prop `lesson?.id` changes explicitly
  useEffect(() => {
    setPersistedLesson(lesson);
    setActiveNode('topic');
    setTitle(lesson?.title || '');
    setSubtitle(lesson?.subtitle || '');
    setSlug(lesson?.slug || '');
    setSlugManuallyEdited(Boolean(lesson?.id));
    setDescription(lesson?.description || '');
    setIntroHtml(lesson?.introHTML || '<p></p>');
    setShowIntroEditor(Boolean(lesson?.introHTML && lesson.introHTML.replace(/<[^>]+>/g, '').trim()));
    setCoverImage(lesson?.coverImage || '');
    setCategoryId(lesson?.categoryId || categories[0]?.id || '');
    setCourseId(lesson?.courseId || '');
    setIcon(lesson?.icon || 'Shield');
    setDifficulty(lesson?.difficulty || 'Beginner');
    setEstimatedDuration(lesson?.estimatedDuration || '15 min read');
    setTags(lesson?.tags || []);
    setSeoDescription(lesson?.seoDescription || '');
    setRelatedLessonIds(lesson?.relatedLessonIds || []);
    setAttachments(lesson?.attachments || []);
    setContentHtml(lesson?.sanitizedContentHTML || '<p></p>');
    setContentJson(lesson?.contentJSON || {});
    setStatus(lesson?.status || 'draft');
    setUpdatedAt(lesson?.updatedAt);
    setIsDirty(false);
    setAutoSaveState('idle');
    setFeedback(null);

    if (lesson?.id) {
      void loadTopicSubtopics(lesson.id);
    } else {
      setSubtopics([]);
    }
  }, [lesson?.id, loadTopicSubtopics]);

  useEffect(() => {
    if (!categoryId && categories.length > 0) {
      setCategoryId(categories[0].id);
    }
  }, [categories, categoryId]);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (!isDirty) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  const markDirty = () => {
    setIsDirty(true);
    setAutoSaveState((prev) => (prev === 'saving' ? prev : 'unsaved'));
  };

  const loadSubtopicIntoEditor = (sub: Subtopic) => {
    setActiveNode(sub.id);
    setSubTitle(sub.title);
    setSubSlug(sub.slug);
    setSubDescription(sub.description || '');
    setSubIcon(sub.icon || 'FileText');
    setSubParentId(sub.parentSubtopicId || '');
    setSubStatus(sub.status || 'draft');
    setSubContentHtml(sub.sanitizedContentHTML || '<p></p>');
    setSubContentJson(sub.contentJSON || {});
    setSubAttachments(sub.attachments || []);
    setSubUpdatedAt(sub.updatedAt);
    setIsDirty(false);
    setAutoSaveState('idle');
  };

  // Save Topic helper (used by Save Draft, Publish, Unpublish, and Auto-Save)
  const persistTopic = useCallback(
    async (
      targetStatus: PublishStatus,
      options: { isAutoSave?: boolean; saveVersion?: boolean; changeSummary?: string } = {}
    ): Promise<Lesson | null> => {
      if (!title.trim()) {
        if (!options.isAutoSave) setFeedback({ type: 'err', text: 'Topic Title is required.' });
        return null;
      }
      if (!categoryId) {
        if (!options.isAutoSave) setFeedback({ type: 'err', text: 'Please select a Category first.' });
        return null;
      }

      if (options.isAutoSave) setAutoSaveState('saving');
      else setSaving(true);

      try {
        const isNew = !persistedLesson?.id;
        const saved = await saveLesson(
          {
            id: persistedLesson?.id,
            title: title.trim(),
            subtitle: subtitle.trim(),
            slug: slug.trim() || slugify(title),
            description: description.trim() || subtitle.trim(),
            introHTML: introHtml,
            coverImage: coverImage.trim(),
            difficulty,
            seoDescription: seoDescription.trim(),
            relatedLessonIds,
            categoryId,
            courseId: courseId || '',
            icon,
            estimatedDuration: estimatedDuration.trim() || '15 min read',
            tags,
            attachments,
            contentJSON: contentJson,
            sanitizedContentHTML: contentHtml,
            status: targetStatus,
            isAutoSave: options.isAutoSave,
            saveVersion: options.saveVersion,
            changeSummary: options.changeSummary,
          },
          isNew
        );

        setPersistedLesson(saved);
        setSlug(saved.slug);
        setSlugManuallyEdited(true);
        setStatus(saved.status);
        setUpdatedAt(saved.updatedAt);
        setIsDirty(false);
        setAutoSaveState('saved');
        setLastSavedText(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
        onLessonChanged?.(saved);

        if (!options.isAutoSave) {
          setFeedback({
            type: 'ok',
            text:
              targetStatus === 'published'
                ? 'Topic published live to the public academy.'
                : targetStatus === 'unpublished'
                ? 'Topic unpublished and hidden from public visitors.'
                : 'Topic draft saved to MySQL database.',
          });
        }
        return saved;
      } catch (err) {
        if (options.isAutoSave) {
          setAutoSaveState('error');
        } else {
          setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save topic.' });
        }
        return null;
      } finally {
        if (!options.isAutoSave) setSaving(false);
      }
    },
    [
      title,
      subtitle,
      slug,
      description,
      introHtml,
      coverImage,
      difficulty,
      seoDescription,
      relatedLessonIds,
      categoryId,
      courseId,
      icon,
      estimatedDuration,
      tags,
      attachments,
      contentJson,
      contentHtml,
      persistedLesson?.id,
      onLessonChanged,
    ]
  );

  // Save Subtopic helper
  const persistSubtopic = useCallback(
    async (
      targetStatus?: PublishStatus,
      options: { isAutoSave?: boolean; saveVersion?: boolean; changeSummary?: string } = {}
    ): Promise<Subtopic | null> => {
      if (activeNode === 'topic') return null;
      if (!subTitle.trim()) {
        if (!options.isAutoSave) setFeedback({ type: 'err', text: 'Subtopic Title is required.' });
        return null;
      }

      if (options.isAutoSave) setAutoSaveState('saving');
      else setSaving(true);

      try {
        const finalStatus = targetStatus ?? subStatus;
        const saved = await updateSubtopic(activeNode, {
          title: subTitle.trim(),
          slug: subSlug.trim() || slugify(subTitle),
          description: subDescription.trim(),
          icon: subIcon,
          parentSubtopicId: subParentId || null,
          status: finalStatus,
          contentJSON: subContentJson,
          sanitizedContentHTML: subContentHtml,
          attachments: subAttachments,
          isAutoSave: options.isAutoSave,
          saveVersion: options.saveVersion,
          changeSummary: options.changeSummary,
        });

        setSubStatus(saved.status);
        setSubSlug(saved.slug);
        setSubUpdatedAt(saved.updatedAt);
        setUpdatedAt(saved.updatedAt || new Date().toISOString());
        setSubtopics((prev) => prev.map((s) => (s.id === saved.id ? saved : s)));
        setIsDirty(false);
        setAutoSaveState('saved');
        setLastSavedText(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
        if (!options.isAutoSave) {
          setFeedback({ type: 'ok', text: `Subtopic "${saved.title}" saved.` });
        }
        return saved;
      } catch (err) {
        if (options.isAutoSave) {
          setAutoSaveState('error');
        } else {
          setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save subtopic.' });
        }
        return null;
      } finally {
        if (!options.isAutoSave) setSaving(false);
      }
    },
    [
      activeNode,
      subTitle,
      subSlug,
      subDescription,
      subIcon,
      subParentId,
      subStatus,
      subContentJson,
      subContentHtml,
      subAttachments,
    ]
  );

  // Debounced Auto-Save Effect (persists strictly to SQLite after 2.5s idle)
  useEffect(() => {
    if (!isDirty || saving) return;
    if (activeNode === 'topic' && (!persistedLesson?.id || !title.trim() || !categoryId)) return;
    if (activeNode !== 'topic' && !subTitle.trim()) return;

    const timer = window.setTimeout(() => {
      if (activeNode === 'topic') {
        void persistTopic(status, { isAutoSave: true });
      } else {
        void persistSubtopic(subStatus, { isAutoSave: true });
      }
    }, 2500);

    return () => window.clearTimeout(timer);
  }, [isDirty, saving, activeNode, persistedLesson?.id, title, categoryId, status, subTitle, subStatus, persistTopic, persistSubtopic]);

  // Switch between Topic & Subtopic cleanly (flushing active dirty edits first)
  const handleSelectOutlineNode = async (target: 'topic' | Subtopic) => {
    if (isDirty) {
      if (activeNode === 'topic' && persistedLesson?.id && title.trim()) {
        await persistTopic(status, { isAutoSave: true });
      } else if (activeNode !== 'topic' && subTitle.trim()) {
        await persistSubtopic(subStatus, { isAutoSave: true });
      }
    }
    if (target === 'topic') {
      setActiveNode('topic');
      setIsDirty(false);
      setAutoSaveState('idle');
    } else {
      loadSubtopicIntoEditor(target);
    }
  };

  // Create Subtopic (auto-saves unsaved topic if title is filled)
  const handleAddSubtopic = async (parentId: string | null = null) => {
    let hostLesson = persistedLesson;
    if (!hostLesson?.id) {
      if (!title.trim()) {
        setFeedback({ type: 'err', text: 'Enter a Topic Title first before adding subtopics.' });
        return;
      }
      hostLesson = await persistTopic('draft', { saveVersion: true, changeSummary: 'Initial topic created before adding subtopic' });
      if (!hostLesson?.id) return;
    }

    if (isDirty && activeNode === 'topic') {
      await persistTopic(status, { isAutoSave: true });
    } else if (isDirty && activeNode !== 'topic') {
      await persistSubtopic(subStatus, { isAutoSave: true });
    }

    const siblingsCount = subtopics.filter((s) => (s.parentSubtopicId || null) === parentId).length;
    try {
      const created = await createSubtopic(hostLesson.id, {
        title: `New Subtopic ${subtopics.length + 1}`,
        parentSubtopicId: parentId,
        sortOrder: siblingsCount,
        status: 'draft',
        sanitizedContentHTML: '<h2>Subtopic Overview</h2><p>Start writing structured cybersecurity notes for this section...</p>',
      });
      setSubtopics((prev) => [...prev, created]);
      if (parentId) {
        setCollapsedIds((prev) => ({ ...prev, [parentId]: false }));
      }
      loadSubtopicIntoEditor(created);
      setFeedback({ type: 'ok', text: `Created "${created.title}". Edit its title and notes below.` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to create subtopic.' });
    }
  };

  const applyNewOutlineOrder = async (nextItems: Subtopic[]) => {
    if (!persistedLesson?.id) return;
    // Recompute per-parent sortOrder cleanly
    const counters = new Map<string, number>();
    const payload = nextItems.map((item) => {
      const key = item.parentSubtopicId || '__ROOT__';
      const idx = counters.get(key) || 0;
      counters.set(key, idx + 1);
      return { id: item.id, parentSubtopicId: item.parentSubtopicId || null, sortOrder: idx };
    });

    const updatedLocal = nextItems.map((it) => {
      const p = payload.find((x) => x.id === it.id);
      return p ? { ...it, sortOrder: p.sortOrder } : it;
    });
    setSubtopics(updatedLocal);

    try {
      const savedList = await reorderSubtopics(persistedLesson.id, payload);
      setSubtopics(savedList);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Reorder failed.' });
    }
  };

  const handleMoveSubSibling = async (item: Subtopic, dir: -1 | 1) => {
    const siblings = subtopics
      .filter((s) => (s.parentSubtopicId || null) === (item.parentSubtopicId || null))
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const idx = siblings.findIndex((s) => s.id === item.id);
    const targetIdx = idx + dir;
    if (idx < 0 || targetIdx < 0 || targetIdx >= siblings.length) return;
    const swapped = [...siblings];
    [swapped[idx], swapped[targetIdx]] = [swapped[targetIdx], swapped[idx]];
    const others = subtopics.filter((s) => (s.parentSubtopicId || null) !== (item.parentSubtopicId || null));
    await applyNewOutlineOrder([...others, ...swapped]);
  };

  const handleDropOnSubtopic = async (targetId: string) => {
    if (!draggedSubId || draggedSubId === targetId) {
      setDraggedSubId(null);
      return;
    }
    const dragged = subtopics.find((s) => s.id === draggedSubId);
    const target = subtopics.find((s) => s.id === targetId);
    setDraggedSubId(null);
    if (!dragged || !target) return;

    // Prevent dropping parent inside its own descendant
    let cur: string | null | undefined = target.parentSubtopicId;
    while (cur) {
      if (cur === dragged.id) return;
      cur = subtopics.find((s) => s.id === cur)?.parentSubtopicId;
    }

    const updated = subtopics.map((s) =>
      s.id === dragged.id ? { ...s, parentSubtopicId: target.parentSubtopicId || null } : s
    );
    const siblings = updated
      .filter((s) => (s.parentSubtopicId || null) === (target.parentSubtopicId || null) && s.id !== dragged.id)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const targetPos = siblings.findIndex((s) => s.id === target.id);
    siblings.splice(Math.max(0, targetPos), 0, updated.find((s) => s.id === dragged.id)!);

    const others = updated.filter((s) => (s.parentSubtopicId || null) !== (target.parentSubtopicId || null));
    await applyNewOutlineOrder([...others, ...siblings]);
  };

  const handleRenameSubmit = async (item: Subtopic) => {
    const trimmed = renameValue.trim();
    setRenamingId(null);
    if (!trimmed || trimmed === item.title) return;
    try {
      const updated = await updateSubtopic(item.id, { title: trimmed });
      setSubtopics((prev) => prev.map((s) => (s.id === item.id ? updated : s)));
      if (activeNode === item.id) {
        setSubTitle(updated.title);
      }
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Rename failed.' });
    }
  };

  const handleDuplicateSubtopic = async (item: Subtopic) => {
    try {
      await duplicateSubtopic(item.id);
      if (persistedLesson?.id) await loadTopicSubtopics(persistedLesson.id);
      setFeedback({ type: 'ok', text: `Duplicated subtopic "${item.title}".` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Duplicate subtopic failed.' });
    }
  };

  const handleDeleteSubtopicConfirmed = async () => {
    if (!confirmDeleteSub) return;
    const target = confirmDeleteSub;
    setConfirmDeleteSub(null);
    try {
      await deleteSubtopic(target.id);
      if (persistedLesson?.id) await loadTopicSubtopics(persistedLesson.id);
      if (activeNode === target.id) {
        setActiveNode('topic');
        setIsDirty(false);
      }
      setFeedback({ type: 'ok', text: `Deleted subtopic "${target.title}".` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Delete failed.' });
    }
  };

  const handleMoveSubtopicConfirmed = async () => {
    if (!moveSubModal || !moveTargetTopicId) return;
    try {
      await moveSubtopic(moveSubModal.id, moveTargetTopicId, null);
      setMoveSubModal(null);
      if (persistedLesson?.id) await loadTopicSubtopics(persistedLesson.id);
      if (activeNode === moveSubModal.id) {
        setActiveNode('topic');
        setIsDirty(false);
      }
      setFeedback({ type: 'ok', text: `Moved "${moveSubModal.title}" to target topic.` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Move subtopic failed.' });
    }
  };

  const handleDuplicateTopic = async () => {
    if (!persistedLesson?.id) return;
    try {
      const cloned = await duplicateLesson(persistedLesson.id);
      setFeedback({ type: 'ok', text: `Duplicated as "${cloned.title}" (Draft). Now editing copy.` });
      onLessonChanged?.(cloned);
      setPersistedLesson(cloned);
      setTitle(cloned.title);
      setSlug(cloned.slug);
      setStatus('draft');
      await loadTopicSubtopics(cloned.id);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Duplicate topic failed.' });
    }
  };

  const handleDeleteTopicConfirmed = async () => {
    if (!persistedLesson?.id) return;
    try {
      await deleteLessonRecord(persistedLesson.id);
      setConfirmDeleteTopic(false);
      setIsDirty(false);
      onDone();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Delete topic failed.' });
    }
  };

  const openVersionHistory = async () => {
    const entityType = activeNode === 'topic' ? 'lesson' : 'subtopic';
    const entityId = activeNode === 'topic' ? persistedLesson?.id : activeNode;
    if (!entityId) {
      setFeedback({ type: 'err', text: 'Save the topic at least once to view Version History.' });
      return;
    }
    setShowVersionModal(true);
    setLoadingVersions(true);
    setCompareVersion(null);
    try {
      const list = await fetchContentVersions(entityType, entityId);
      setVersions(list);
      if (list.length > 0) setCompareVersion(list[0]);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to load version history.' });
    } finally {
      setLoadingVersions(false);
    }
  };

  const handleRestoreVersion = async (v: ContentVersion) => {
    try {
      const res = await restoreContentVersion(v.id);
      if (res.restoredType === 'lesson') {
        const restored = res.entity as Lesson;
        setPersistedLesson(restored);
        setTitle(restored.title);
        setSubtitle(restored.subtitle || '');
        setDescription(restored.description || '');
        setIntroHtml(restored.introHTML || '<p></p>');
        setContentHtml(restored.sanitizedContentHTML || '<p></p>');
        setContentJson(restored.contentJSON || {});
        setStatus(restored.status);
        setUpdatedAt(restored.updatedAt);
        onLessonChanged?.(restored);
      } else {
        const restored = res.entity as Subtopic;
        setSubtopics((prev) => prev.map((s) => (s.id === restored.id ? restored : s)));
        loadSubtopicIntoEditor(restored);
      }
      setIsDirty(false);
      setShowVersionModal(false);
      setFeedback({ type: 'ok', text: `Restored content from Version ${v.versionNumber} (recorded as new version).` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Restore failed.' });
    }
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCoverUploading(true);
    try {
      const uploaded = await uploadFileToStorage(file, 'cms-media');
      setCoverImage(uploaded.downloadURL);
      markDirty();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Cover upload failed.' });
    } finally {
      setCoverUploading(false);
      e.target.value = '';
    }
  };

  const handleAddTag = () => {
    const t = tagDraft.trim();
    if (!t || tags.includes(t)) {
      setTagDraft('');
      return;
    }
    setTags((prev) => [...prev, t]);
    setTagDraft('');
    markDirty();
  };

  const tree = useMemo(() => buildSubtopicTree(subtopics), [subtopics]);
  const activeCatName = categories.find((c) => c.id === categoryId)?.name || 'Uncategorized';
  const ActiveIconComp = ICON_COMPONENTS[activeNode === 'topic' ? icon : subIcon] || Shield;

  const renderTreeNodes = (nodes: TreeNode[]): React.ReactNode =>
    nodes.map((node) => {
      const hasChildren = node.children.length > 0;
      const isCollapsed = Boolean(collapsedIds[node.item.id]);
      const isSelected = activeNode === node.item.id;
      const isRenaming = renamingId === node.item.id;

      return (
        <div key={node.item.id} style={{ paddingLeft: `${node.depth * 12}px` }} className="space-y-1">
          <div
            draggable
            onDragStart={() => setDraggedSubId(node.item.id)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => void handleDropOnSubtopic(node.item.id)}
            className={cn(
              'group rounded-lg border px-2 py-1.5 flex items-center gap-1.5 transition cursor-pointer',
              isSelected
                ? 'bg-cyber-cyan/15 border-cyber-cyan/40 text-white'
                : 'bg-white/[0.02] border-transparent hover:border-white/10 hover:bg-white/[0.04] text-gray-300'
            )}
            onClick={() => void handleSelectOutlineNode(node.item)}
          >
            <GripVertical className="w-3.5 h-3.5 text-gray-600 shrink-0 cursor-grab" />
            {hasChildren ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setCollapsedIds((prev) => ({ ...prev, [node.item.id]: !isCollapsed }));
                }}
                className="text-gray-400 hover:text-white shrink-0"
              >
                {isCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            ) : (
              <FileText className={cn('w-3.5 h-3.5 shrink-0', isSelected ? 'text-cyber-cyan' : 'text-gray-500')} />
            )}

            <div className="flex-1 min-w-0">
              {isRenaming ? (
                <input
                  autoFocus
                  type="text"
                  value={renameValue}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => setRenameValue(e.target.value)}
                  onBlur={() => void handleRenameSubmit(node.item)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleRenameSubmit(node.item);
                    if (e.key === 'Escape') setRenamingId(null);
                  }}
                  className="w-full bg-black/60 border border-cyber-cyan rounded px-1.5 py-0.5 text-xs text-white outline-none"
                />
              ) : (
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium truncate">{node.item.title}</span>
                  <span
                    className={cn(
                      'w-1.5 h-1.5 rounded-full shrink-0',
                      node.item.status === 'published'
                        ? 'bg-emerald-400'
                        : node.item.status === 'unpublished'
                        ? 'bg-gray-500'
                        : 'bg-amber-400'
                    )}
                    title={`Status: ${node.item.status}`}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Selected/Hover quick controls for tree item */}
          {isSelected && (
            <div className="flex flex-wrap items-center gap-1 pl-5 pb-1 text-[10px] text-gray-400">
              <button
                type="button"
                onClick={() => void handleAddSubtopic(node.item.id)}
                className="px-1.5 py-0.5 rounded bg-white/5 hover:text-cyber-cyan"
                title="Add nested subtopic"
              >
                + Child
              </button>
              <button
                type="button"
                onClick={() => void handleMoveSubSibling(node.item, -1)}
                className="p-0.5 rounded bg-white/5 hover:text-white"
                title="Move Up"
              >
                <ArrowUp className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => void handleMoveSubSibling(node.item, 1)}
                className="p-0.5 rounded bg-white/5 hover:text-white"
                title="Move Down"
              >
                <ArrowDown className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setRenamingId(node.item.id);
                  setRenameValue(node.item.title);
                }}
                className="p-0.5 rounded bg-white/5 hover:text-white"
                title="Rename"
              >
                <Edit3 className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => void handleDuplicateSubtopic(node.item)}
                className="p-0.5 rounded bg-white/5 hover:text-white"
                title="Duplicate"
              >
                <Copy className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const others = allLessons.filter((l) => l.id !== persistedLesson?.id);
                  setMoveTargetTopicId(others[0]?.id || '');
                  setMoveSubModal(node.item);
                }}
                className="p-0.5 rounded bg-white/5 hover:text-cyber-cyan"
                title="Move to another topic"
              >
                <FolderInput className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteSub(node.item)}
                className="p-0.5 rounded bg-white/5 hover:text-red-400"
                title="Delete subtopic"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          )}

          {hasChildren && !isCollapsed && <div className="space-y-1">{renderTreeNodes(node.children)}</div>}
        </div>
      );
    });

  return (
    <div className="space-y-5">
      {/* Top Breadcrumb + Utility Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-[11px] font-mono text-gray-400 flex items-center gap-1.5 mb-1">
            <span>Admin</span>
            <ChevronRight className="w-3 h-3" />
            <span className="text-cyber-cyan">Topic Studio</span>
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Topic Studio</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Accurate Backend Auto-Save State Indicator */}
          <div className="px-3 py-1.5 rounded-lg bg-[#081022] border border-white/10 text-xs font-mono flex items-center gap-2">
            {autoSaveState === 'saving' && (
              <>
                <Loader2 className="w-3.5 h-3.5 text-cyber-cyan animate-spin" />
                <span className="text-cyber-cyan">Saving...</span>
              </>
            )}
            {autoSaveState === 'saved' && (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-300">Saved {lastSavedText}</span>
              </>
            )}
            {autoSaveState === 'unsaved' && <span className="text-amber-300">Unsaved changes</span>}
            {autoSaveState === 'error' && (
              <button
                type="button"
                onClick={() =>
                  activeNode === 'topic' ? void persistTopic(status) : void persistSubtopic(subStatus)
                }
                className="text-red-400 hover:underline flex items-center gap-1"
              >
                <RefreshCw className="w-3 h-3" /> Save failed · Retry
              </button>
            )}
            {autoSaveState === 'idle' && <span className="text-gray-400">Ready</span>}
          </div>

          <button
            type="button"
            onClick={() => setShowTemplates(!showTemplates)}
            className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-semibold text-gray-200 hover:border-cyber-cyan/40 flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5 text-cyber-pink" /> Templates
          </button>

          <button
            type="button"
            onClick={() => void openVersionHistory()}
            className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-semibold text-gray-200 hover:border-cyber-cyan/40 flex items-center gap-1.5"
          >
            <History className="w-3.5 h-3.5 text-cyber-cyan" /> History
          </button>

          <button
            type="button"
            onClick={() => setPreviewMode(!previewMode)}
            className={cn(
              'px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition',
              previewMode
                ? 'bg-cyber-cyan text-cyber-bg border-cyber-cyan font-bold'
                : 'bg-white/5 border-white/10 text-gray-200 hover:border-white/30'
            )}
          >
            <Eye className="w-3.5 h-3.5" /> {previewMode ? 'Back to Editor' : 'Preview'}
          </button>

          <button
            type="button"
            onClick={() => (isDirty ? setConfirmLeaveModal(true) : onDone())}
            className="px-3.5 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-semibold text-gray-200 hover:bg-white/10 flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Topics
          </button>
        </div>
      </div>

      {/* 4 Top Topic Summary Cards (Real Data) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-xl bg-[#071022] border border-white/10 p-4 flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-cyber-cyan/10 text-cyber-cyan shrink-0">
            <FileText className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-gray-400">Topic Title</div>
            <div className="text-sm font-bold text-white truncate">{title.trim() || 'Untitled New Topic'}</div>
          </div>
        </div>

        <div className="rounded-xl bg-[#071022] border border-white/10 p-4 flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-amber-500/10 text-amber-400 shrink-0">
            <Layers className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-gray-400">Category</div>
            <div className="text-sm font-bold text-white truncate">{activeCatName}</div>
          </div>
        </div>

        <div className="rounded-xl bg-[#071022] border border-white/10 p-4 flex items-center gap-3">
          <div
            className={cn(
              'p-2.5 rounded-lg shrink-0',
              status === 'published'
                ? 'bg-emerald-500/10 text-emerald-400'
                : status === 'unpublished'
                ? 'bg-gray-500/15 text-gray-300'
                : 'bg-amber-500/10 text-amber-400'
            )}
          >
            <Globe className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-gray-400">Status</div>
            <div className="text-sm font-bold text-white capitalize">{status}</div>
          </div>
        </div>

        <div className="rounded-xl bg-[#071022] border border-white/10 p-4 flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-sky-500/10 text-sky-400 shrink-0">
            <Clock className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-gray-400">Last Updated</div>
            <div className="text-xs font-bold text-white truncate tabular-nums">{formatDateTimeReadable(updatedAt)}</div>
          </div>
        </div>
      </div>

      {/* Templates Drawer */}
      {showTemplates && (
        <div className="rounded-2xl bg-[#071022] border border-cyber-cyan/30 p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">Insert Content Template into Active Section</h3>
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
                  if (activeNode === 'topic') setContentHtml(tpl.html);
                  else setSubContentHtml(tpl.html);
                  markDirty();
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
            'p-3 rounded-xl border text-xs font-medium flex items-center justify-between',
            feedback.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-red-500/10 border-red-500/30 text-red-300'
          )}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-[10px] uppercase opacity-75 hover:opacity-100">
            Dismiss
          </button>
        </div>
      )}

      {/* Student Preview Mode OR 3-Column Topic Studio */}
      {previewMode ? (
        <div className="rounded-2xl bg-[#071022] border border-white/15 p-6 md:p-10 space-y-8">
          <div className="border-b border-white/10 pb-6 flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2 max-w-3xl">
              <div className="text-xs font-mono text-cyber-cyan uppercase tracking-wider">
                Student View Preview · {activeCatName} · {difficulty} · {estimatedDuration}
              </div>
              <h2 className="text-3xl md:text-4xl font-black text-white">
                {activeNode === 'topic' ? title || 'Untitled Topic' : `${title || 'Topic'} — ${subTitle}`}
              </h2>
              {activeNode === 'topic' && subtitle && <p className="text-gray-400 text-base">{subtitle}</p>}
              {activeNode !== 'topic' && subDescription && <p className="text-gray-400 text-base">{subDescription}</p>}
              <div className="text-xs text-gray-500 font-mono">Last updated: {formatDateTimeReadable(updatedAt)}</div>
            </div>
            {coverImage && activeNode === 'topic' && (
              <img src={coverImage} alt={title} className="w-48 h-28 object-cover rounded-xl border border-white/10" />
            )}
          </div>

          {activeNode === 'topic' && showIntroEditor && introHtml.replace(/<[^>]+>/g, '').trim() && (
            <div className="rounded-xl border border-cyber-cyan/25 bg-cyber-cyan/5 p-5">
              <SafeRichContent html={introHtml} />
            </div>
          )}

          <SafeRichContent html={activeNode === 'topic' ? contentHtml : subContentHtml} />
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* LEFT COLUMN: Content Outline Tree */}
          <aside className="xl:col-span-3 rounded-2xl bg-[#071022] border border-white/10 p-4 space-y-3 xl:sticky xl:top-20">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">Content Outline</h2>
              <span className="text-[11px] font-mono tabular-nums text-gray-400">{subtopics.length} subtopics</span>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void handleAddSubtopic(null)}
                className="flex-1 py-2 px-3 rounded-xl bg-cyber-cyan text-cyber-bg text-xs font-bold flex items-center justify-center gap-1.5 hover:opacity-95"
              >
                <Plus className="w-3.5 h-3.5" /> Add Subtopic
              </button>
              {activeNode !== 'topic' && (
                <button
                  type="button"
                  onClick={() => void handleAddSubtopic(activeNode)}
                  className="py-2 px-2.5 rounded-xl bg-white/5 border border-white/10 text-xs font-semibold text-gray-200 hover:border-cyber-cyan/40"
                  title="Add Nested Subtopic inside selected subtopic"
                >
                  + Nest
                </button>
              )}
            </div>

            {/* Parent Topic Root Node */}
            <button
              type="button"
              onClick={() => void handleSelectOutlineNode('topic')}
              className={cn(
                'w-full text-left px-3 py-2.5 rounded-xl border flex items-center justify-between gap-2 transition',
                activeNode === 'topic'
                  ? 'bg-cyber-cyan text-cyber-bg border-cyber-cyan font-bold'
                  : 'bg-white/5 border-white/10 text-white hover:border-cyber-cyan/40'
              )}
            >
              <div className="flex items-center gap-2 min-w-0">
                <ActiveIconComp className="w-4 h-4 shrink-0" />
                <span className="text-xs truncate">{title.trim() || 'Main Topic Overview'}</span>
              </div>
              <span className="text-[10px] font-mono uppercase opacity-80 shrink-0">Root</span>
            </button>

            {/* Hierarchical Subtopic Nodes */}
            <div className="space-y-1 max-h-[540px] overflow-y-auto pr-1">
              {loadingSubtopics ? (
                <div className="py-6 text-center text-xs text-gray-500">Loading outline...</div>
              ) : tree.length === 0 ? (
                <p className="text-xs text-gray-500 py-4 text-center">
                  No subtopics yet. Click "Add Subtopic" to build structured modules and nested sub-sections.
                </p>
              ) : (
                renderTreeNodes(tree)
              )}
            </div>
          </aside>

          {/* CENTER COLUMN: Topic or Subtopic Details + Rich Editor */}
          <section className="xl:col-span-6 space-y-5 min-w-0">
            {activeNode === 'topic' ? (
              <div className="rounded-2xl bg-[#071022] border border-white/10 p-5 space-y-5">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <h2 className="text-sm font-bold text-white">Topic Details</h2>
                  <span className="text-[11px] font-mono text-gray-400">Main Topic &amp; Introduction</span>
                </div>

                {/* Title, Subtitle, Icon, Cover Image */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                  <div className="md:col-span-7 space-y-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-gray-300 mb-1">Title *</label>
                      <input
                        type="text"
                        value={title}
                        onChange={(e) => {
                          const v = e.target.value;
                          setTitle(v);
                          if (!slugManuallyEdited) setSlug(slugify(v));
                          markDirty();
                        }}
                        placeholder="Enter topic title manually..."
                        className="w-full bg-[#040a16] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white focus:border-cyber-cyan outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-gray-300 mb-1">Subtitle / Short Description</label>
                      <input
                        type="text"
                        value={subtitle}
                        onChange={(e) => {
                          setSubtitle(e.target.value);
                          markDirty();
                        }}
                        placeholder="Concise summary of what this topic teaches"
                        className="w-full bg-[#040a16] border border-white/15 rounded-xl px-3.5 py-2 text-xs text-white focus:border-cyber-cyan outline-none"
                      />
                    </div>
                  </div>

                  {/* Icon + Cover Image */}
                  <div className="md:col-span-5 grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-gray-300 mb-1">Icon</label>
                      <div className="h-24 rounded-xl bg-[#040a16] border border-white/15 p-2 flex flex-col items-center justify-between">
                        <ActiveIconComp className="w-7 h-7 text-cyber-cyan mt-1" />
                        <select
                          value={icon}
                          onChange={(e) => {
                            setIcon(e.target.value);
                            markDirty();
                          }}
                          className="w-full bg-[#0a1326] border border-white/10 rounded-lg px-2 py-1 text-[11px] text-white outline-none"
                        >
                          {TOPIC_ICONS.map((ic) => (
                            <option key={ic} value={ic}>
                              {ic}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-gray-300 mb-1">Cover Image</label>
                      <div className="h-24 rounded-xl bg-[#040a16] border border-white/15 overflow-hidden relative group flex items-center justify-center">
                        {coverImage ? (
                          <img src={coverImage} alt="Topic cover" className="w-full h-full object-cover" />
                        ) : (
                          <ImageIcon className="w-6 h-6 text-gray-600" />
                        )}
                        <div className="absolute inset-x-1 bottom-1 flex gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setMediaPicker({
                                open: true,
                                acceptKind: 'image',
                                onPick: (item) => {
                                  setCoverImage(item.downloadURL);
                                  markDirty();
                                },
                              })
                            }
                            className="flex-1 py-1 rounded bg-black/80 text-[10px] font-semibold text-cyber-cyan hover:bg-black text-center"
                          >
                            {coverImage ? 'Change' : 'Choose'}
                          </button>
                          <button
                            type="button"
                            onClick={() => coverUploadRef.current?.click()}
                            className="px-1.5 py-1 rounded bg-black/80 text-[10px] text-gray-200 hover:bg-black"
                            title="Quick upload cover image"
                          >
                            {coverUploading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                          </button>
                        </div>
                        <input
                          ref={coverUploadRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={handleCoverUpload}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Category, Course, Difficulty, Reading Time */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-gray-300 mb-1">Category *</label>
                    <select
                      value={categoryId}
                      onChange={(e) => {
                        setCategoryId(e.target.value);
                        markDirty();
                      }}
                      className="w-full bg-[#040a16] border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-cyber-cyan"
                    >
                      <option value="">Select Category</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-gray-300 mb-1">Course Track</label>
                    <select
                      value={courseId}
                      onChange={(e) => {
                        setCourseId(e.target.value);
                        markDirty();
                      }}
                      className="w-full bg-[#040a16] border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-cyber-cyan"
                    >
                      <option value="">Standalone Topic</option>
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-gray-300 mb-1">Difficulty Level</label>
                    <select
                      value={difficulty}
                      onChange={(e) => {
                        setDifficulty(e.target.value as DifficultyLevel);
                        markDirty();
                      }}
                      className="w-full bg-[#040a16] border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-cyber-cyan"
                    >
                      {DIFFICULTIES.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-gray-300 mb-1">Reading Time</label>
                    <input
                      type="text"
                      value={estimatedDuration}
                      onChange={(e) => {
                        setEstimatedDuration(e.target.value);
                        markDirty();
                      }}
                      placeholder="15 min read"
                      className="w-full bg-[#040a16] border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-cyber-cyan"
                    />
                  </div>
                </div>

                {/* Tags Chip Input + Cover URL */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-gray-300 mb-1">Tags</label>
                    <div className="bg-[#040a16] border border-white/15 rounded-xl p-2 flex flex-wrap items-center gap-1.5">
                      {tags.map((t) => (
                        <span
                          key={t}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-cyber-cyan/10 border border-cyber-cyan/30 text-[11px] text-cyber-cyan"
                        >
                          {t}
                          <button
                            type="button"
                            onClick={() => {
                              setTags((prev) => prev.filter((x) => x !== t));
                              markDirty();
                            }}
                            className="hover:text-white"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                      <input
                        type="text"
                        value={tagDraft}
                        onChange={(e) => setTagDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ',') {
                            e.preventDefault();
                            handleAddTag();
                          }
                        }}
                        placeholder="+ Add Tag (Enter)"
                        className="bg-transparent text-xs text-white outline-none flex-1 min-w-[100px] px-1"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-gray-300 mb-1">Summary Card Description</label>
                    <input
                      type="text"
                      value={description}
                      onChange={(e) => {
                        setDescription(e.target.value);
                        markDirty();
                      }}
                      placeholder="Shown on topic cards and search results"
                      className="w-full bg-[#040a16] border border-white/15 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none focus:border-cyber-cyan"
                    />
                  </div>
                </div>

                {/* Dedicated Rich-Text Topic Introduction */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setShowIntroEditor(!showIntroEditor)}
                      className="text-xs font-semibold text-cyber-cyan flex items-center gap-1.5"
                    >
                      {showIntroEditor ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                      Topic Introduction (Rich Text)
                    </button>
                    <span className="text-[10px] font-mono text-gray-500">Shown at top of topic page</span>
                  </div>

                  {showIntroEditor && (
                    <RichContentEditor
                      variant="compact"
                      showTocBar={false}
                      html={introHtml}
                      placeholder="Write a clear executive summary, prerequisites, or learning objectives..."
                      onChange={(h) => {
                        setIntroHtml(h);
                        markDirty();
                      }}
                      onOpenMediaPicker={(onSelect, accept) =>
                        setMediaPicker({ open: true, acceptKind: accept || 'image', onPick: onSelect })
                      }
                    />
                  )}
                </div>

                {/* Main Rich-Text Educational Content */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-white">Main Topic Content</label>
                    <span className="text-[11px] font-mono text-gray-400">Supports Code Highlighting, Callouts, Exercises &amp; Quizzes</span>
                  </div>
                  <RichContentEditor
                    variant="full"
                    html={contentHtml}
                    onChange={(h, j, stats) => {
                      setContentHtml(h);
                      setContentJson(j);
                      if (!lesson?.estimatedDuration && stats.words > 40) {
                        setEstimatedDuration(estimateReadingTime(stats.text));
                      }
                      markDirty();
                    }}
                    onOpenMediaPicker={(onSelect, accept) =>
                      setMediaPicker({ open: true, acceptKind: accept || 'image', onPick: onSelect })
                    }
                    onAttachmentUploaded={(item) => {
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
                      ]);
                      markDirty();
                    }}
                  />
                </div>

                {/* Attachments Panel */}
                <AttachmentsBox
                  attachments={attachments}
                  onRemove={(id) => {
                    setAttachments((prev) => prev.filter((a) => a.id !== id));
                    markDirty();
                  }}
                  onAdd={(att) => {
                    setAttachments((prev) => [...prev, att]);
                    markDirty();
                  }}
                />
              </div>
            ) : (
              /* SUBTOPIC EDITOR IN CENTER COLUMN */
              <div className="rounded-2xl bg-[#071022] border border-cyber-cyan/25 p-5 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <div>
                    <div className="text-[11px] font-mono text-cyber-cyan uppercase">Editing Subtopic under "{title || 'Topic'}"</div>
                    <h2 className="text-base font-bold text-white mt-0.5">{subTitle || 'Untitled Subtopic'}</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleSelectOutlineNode('topic')}
                    className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs text-gray-300 hover:text-white"
                  >
                    Return to Parent Topic
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-gray-300 mb-1">Subtopic Title *</label>
                    <input
                      type="text"
                      value={subTitle}
                      onChange={(e) => {
                        setSubTitle(e.target.value);
                        markDirty();
                      }}
                      className="w-full bg-[#040a16] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white focus:border-cyber-cyan outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-gray-300 mb-1">Subtopic Slug</label>
                    <input
                      type="text"
                      value={subSlug}
                      onChange={(e) => {
                        setSubSlug(e.target.value);
                        markDirty();
                      }}
                      className="w-full bg-[#040a16] border border-white/15 rounded-xl px-3 py-2 text-xs font-mono text-gray-300 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-gray-300 mb-1">Parent Subtopic (Nesting)</label>
                    <select
                      value={subParentId}
                      onChange={(e) => {
                        setSubParentId(e.target.value);
                        markDirty();
                      }}
                      className="w-full bg-[#040a16] border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none"
                    >
                      <option value="">Top-Level Subtopic</option>
                      {subtopics
                        .filter((s) => s.id !== activeNode)
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            Inside: {s.title}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-gray-300 mb-1">Subtopic Status</label>
                    <select
                      value={subStatus}
                      onChange={(e) => {
                        setSubStatus(e.target.value as PublishStatus);
                        markDirty();
                      }}
                      className="w-full bg-[#040a16] border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none"
                    >
                      <option value="draft">Draft</option>
                      <option value="published">Published</option>
                      <option value="unpublished">Unpublished</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-gray-300 mb-1">Short Description</label>
                    <input
                      type="text"
                      value={subDescription}
                      onChange={(e) => {
                        setSubDescription(e.target.value);
                        markDirty();
                      }}
                      placeholder="Brief overview of this subtopic..."
                      className="w-full bg-[#040a16] border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none"
                    />
                  </div>
                </div>

                <RichContentEditor
                  variant="full"
                  html={subContentHtml}
                  placeholder="Write detailed notes, syntax examples, labs, and exercises for this subtopic..."
                  onChange={(h, j) => {
                    setSubContentHtml(h);
                    setSubContentJson(j);
                    markDirty();
                  }}
                  onOpenMediaPicker={(onSelect, accept) =>
                    setMediaPicker({ open: true, acceptKind: accept || 'image', onPick: onSelect })
                  }
                  onAttachmentUploaded={(item) => {
                    setSubAttachments((prev) => [
                      ...prev,
                      {
                        id: item.id,
                        name: item.originalName || item.fileName,
                        url: item.downloadURL,
                        storagePath: item.storagePath,
                        mimeType: item.mimeType,
                        size: item.size,
                      },
                    ]);
                    markDirty();
                  }}
                />

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <span className="text-[11px] font-mono text-gray-400">
                    Subtopic updated: {formatDateTimeReadable(subUpdatedAt)}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void persistSubtopic('draft', { saveVersion: true, changeSummary: 'Subtopic draft saved' })}
                      className="px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-white hover:bg-white/10"
                    >
                      Save Subtopic Draft
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void persistSubtopic('published', { saveVersion: true, changeSummary: 'Subtopic published' })}
                      className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold"
                    >
                      Publish Subtopic
                    </button>
                  </div>
                </div>

                <AttachmentsBox
                  attachments={subAttachments}
                  onRemove={(id) => {
                    setSubAttachments((prev) => prev.filter((a) => a.id !== id));
                    markDirty();
                  }}
                  onAdd={(att) => {
                    setSubAttachments((prev) => [...prev, att]);
                    markDirty();
                  }}
                />
              </div>
            )}
          </section>

          {/* RIGHT COLUMN: Publishing Panel, SEO, Related Topics, Actions */}
          <aside className="xl:col-span-3 space-y-4 xl:sticky xl:top-20">
            <div className="rounded-2xl bg-[#071022] border border-white/10 p-4 space-y-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <h2 className="text-sm font-bold text-white">Publishing Panel</h2>
                <span className="text-[11px] font-mono text-gray-400 capitalize">
                  {activeNode === 'topic' ? status : subStatus}
                </span>
              </div>

              {/* Publishing Status Segmented Control */}
              <div>
                <label className="block text-[11px] font-semibold text-gray-300 mb-1.5">Publishing Status</label>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#040a16] border border-white/10">
                  {(['draft', 'published', 'unpublished'] as PublishStatus[]).map((st) => {
                    const current = activeNode === 'topic' ? status : subStatus;
                    const active = current === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => {
                          if (activeNode === 'topic') setStatus(st);
                          else setSubStatus(st);
                          markDirty();
                        }}
                        className={cn(
                          'py-1.5 rounded-lg text-[11px] font-semibold capitalize transition',
                          active
                            ? st === 'published'
                              ? 'bg-emerald-500 text-slate-950 font-bold'
                              : st === 'draft'
                              ? 'bg-cyber-cyan text-slate-950 font-bold'
                              : 'bg-gray-600 text-white font-bold'
                            : 'text-gray-400 hover:text-white'
                        )}
                      >
                        {st}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* SEO Settings */}
              <div className="space-y-3 pt-1 border-t border-white/10">
                <div className="text-xs font-bold text-white">SEO Settings</div>
                <div>
                  <label className="block text-[11px] font-semibold text-gray-300 mb-1">Slug</label>
                  <input
                    type="text"
                    value={activeNode === 'topic' ? slug : subSlug}
                    onChange={(e) => {
                      if (activeNode === 'topic') {
                        setSlug(e.target.value);
                        setSlugManuallyEdited(true);
                      } else {
                        setSubSlug(e.target.value);
                      }
                      markDirty();
                    }}
                    placeholder="unique-topic-slug"
                    className="w-full bg-[#040a16] border border-white/15 rounded-xl px-3 py-2 text-xs font-mono text-gray-200 outline-none focus:border-cyber-cyan"
                  />
                </div>

                {activeNode === 'topic' && (
                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <label className="font-semibold text-gray-300">Meta Description</label>
                      <span className={cn('font-mono tabular-nums', seoDescription.length > 160 ? 'text-amber-400' : 'text-gray-500')}>
                        {seoDescription.length}/160
                      </span>
                    </div>
                    <textarea
                      rows={3}
                      maxLength={320}
                      value={seoDescription}
                      onChange={(e) => {
                        setSeoDescription(e.target.value);
                        markDirty();
                      }}
                      placeholder="Concise summary for search engines and topic cards..."
                      className="w-full bg-[#040a16] border border-white/15 rounded-xl px-3 py-2 text-xs text-gray-200 outline-none focus:border-cyber-cyan resize-none"
                    />
                  </div>
                )}
              </div>

              {/* Related Topics Selector */}
              {activeNode === 'topic' && (
                <div className="space-y-2 pt-2 border-t border-white/10">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-white">Related Topics</label>
                    <span className="text-[10px] font-mono text-gray-400">{relatedLessonIds.length} linked</span>
                  </div>
                  <input
                    type="text"
                    value={relatedSearch}
                    onChange={(e) => setRelatedSearch(e.target.value)}
                    placeholder="Filter existing topics..."
                    className="w-full bg-[#040a16] border border-white/10 rounded-lg px-2.5 py-1.5 text-[11px] text-white outline-none"
                  />
                  <div className="max-h-32 overflow-y-auto space-y-1 pr-1">
                    {allLessons
                      .filter(
                        (l) =>
                          l.id !== persistedLesson?.id &&
                          (!relatedSearch.trim() || l.title.toLowerCase().includes(relatedSearch.trim().toLowerCase()))
                      )
                      .map((l) => {
                        const checked = relatedLessonIds.includes(l.id);
                        return (
                          <label
                            key={l.id}
                            className="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-white/5 cursor-pointer text-xs text-gray-300"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                setRelatedLessonIds((prev) =>
                                  checked ? prev.filter((x) => x !== l.id) : [...prev, l.id]
                                );
                                markDirty();
                              }}
                              className="accent-[#00f2ff]"
                            />
                            <span className="truncate">{l.title}</span>
                          </label>
                        );
                      })}
                    {allLessons.filter((l) => l.id !== persistedLesson?.id).length === 0 && (
                      <p className="text-[11px] text-gray-500">Create additional topics to link related reading paths.</p>
                    )}
                  </div>
                </div>
              )}

              {/* Primary Publishing Action Buttons */}
              <div className="space-y-2 pt-2 border-t border-white/10">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      activeNode === 'topic'
                        ? void persistTopic('draft', { saveVersion: true, changeSummary: 'Saved draft' })
                        : void persistSubtopic('draft', { saveVersion: true, changeSummary: 'Saved subtopic draft' })
                    }
                    className="py-2.5 px-3 rounded-xl bg-sky-500/20 border border-sky-500/40 text-sky-200 text-xs font-bold hover:bg-sky-500/30 flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" /> Save Draft
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode(!previewMode)}
                    className="py-2.5 px-3 rounded-xl bg-white/5 border border-white/15 text-gray-200 text-xs font-bold hover:bg-white/10 flex items-center justify-center gap-1.5"
                  >
                    <Eye className="w-3.5 h-3.5" /> Preview
                  </button>
                </div>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    activeNode === 'topic'
                      ? void persistTopic('published', {
                          saveVersion: true,
                          changeSummary: status === 'published' ? 'Updated published topic' : 'Published topic',
                        })
                      : void persistSubtopic('published', {
                          saveVersion: true,
                          changeSummary: subStatus === 'published' ? 'Updated published subtopic' : 'Published subtopic',
                        })
                  }
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  {activeNode === 'topic'
                    ? status === 'published'
                      ? 'Update Published Content'
                      : 'Publish Topic'
                    : subStatus === 'published'
                    ? 'Update Published Subtopic'
                    : 'Publish Subtopic'}
                </button>

                {((activeNode === 'topic' && status === 'published') ||
                  (activeNode !== 'topic' && subStatus === 'published')) && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      activeNode === 'topic'
                        ? void persistTopic('unpublished', { saveVersion: true, changeSummary: 'Unpublished topic' })
                        : void persistSubtopic('unpublished', { saveVersion: true, changeSummary: 'Unpublished subtopic' })
                    }
                    className="w-full py-2 px-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-semibold hover:bg-amber-500/20 flex items-center justify-center gap-1.5"
                  >
                    <EyeOff className="w-3.5 h-3.5" /> Unpublish
                  </button>
                )}
              </div>

              {/* Topic Utilities (Duplicate, Delete with confirmation) */}
              {persistedLesson?.id && (
                <div className="pt-2 border-t border-white/10 flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleDuplicateTopic()}
                    className="w-full py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-gray-200 flex items-center justify-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5 text-cyber-cyan" /> Duplicate Topic
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteTopic(true)}
                    className="w-full py-2 px-3 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-xs text-red-300 flex items-center justify-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete Topic
                  </button>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Media Picker Modal */}
      <MediaPickerModal
        open={mediaPicker.open}
        acceptKind={mediaPicker.acceptKind}
        onClose={() => setMediaPicker({ open: false, acceptKind: 'image', onPick: null })}
        onSelect={(item) => mediaPicker.onPick?.(item)}
      />

      {/* Version History & Compare Drawer Modal */}
      {showVersionModal && (
        <div className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-4xl max-h-[85vh] bg-[#071022] border border-white/15 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <History className="w-4 h-4 text-cyber-cyan" /> Version History
                </h3>
                <p className="text-xs text-gray-400">Inspect revisions, compare saved snapshots, and restore cleanly</p>
              </div>
              <button type="button" onClick={() => setShowVersionModal(false)} className="p-1.5 text-gray-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-hidden grid grid-cols-1 md:grid-cols-12">
              <div className="md:col-span-5 border-r border-white/10 overflow-y-auto p-4 space-y-2.5">
                {loadingVersions ? (
                  <div className="py-10 text-center text-xs text-gray-400">Loading revision history...</div>
                ) : versions.length === 0 ? (
                  <div className="py-10 text-center text-xs text-gray-500">
                    No saved versions yet. Save Draft or Publish to record a revision snapshot.
                  </div>
                ) : (
                  versions.map((v) => (
                    <div
                      key={v.id}
                      onClick={() => setCompareVersion(v)}
                      className={cn(
                        'p-3 rounded-xl border cursor-pointer transition space-y-1',
                        compareVersion?.id === v.id
                          ? 'bg-cyber-cyan/10 border-cyber-cyan/40'
                          : 'bg-white/[0.03] border-white/10 hover:border-white/20'
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-white">v{v.versionNumber} · {v.status}</span>
                        <span className="text-[10px] font-mono text-gray-400">{formatDateTimeReadable(v.createdAt)}</span>
                      </div>
                      <div className="text-xs text-gray-300 truncate">{v.title}</div>
                      <div className="text-[11px] text-gray-500">{v.changeSummary || 'Snapshot saved'} · {v.createdByEmail}</div>
                    </div>
                  ))
                )}
              </div>

              <div className="md:col-span-7 overflow-y-auto p-5 space-y-4">
                {compareVersion ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
                      <div>
                        <div className="text-xs font-mono text-cyber-cyan uppercase">Comparing Revision v{compareVersion.versionNumber}</div>
                        <h4 className="text-base font-bold text-white">{compareVersion.title}</h4>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleRestoreVersion(compareVersion)}
                        className="px-3.5 py-2 rounded-xl bg-cyber-cyan text-cyber-bg text-xs font-bold flex items-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Restore This Version
                      </button>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-[#040a16] p-4 max-h-[420px] overflow-y-auto">
                      <SafeRichContent html={compareVersion.sanitizedContentHTML} />
                    </div>
                  </>
                ) : (
                  <div className="py-12 text-center text-xs text-gray-500">Select a version from the left to inspect and restore.</div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Move Subtopic Modal */}
      {moveSubModal && (
        <div className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#071022] border border-white/15 rounded-2xl p-5 space-y-4">
            <h3 className="text-base font-bold text-white">Move Subtopic</h3>
            <p className="text-xs text-gray-400">
              Move <strong className="text-white">"{moveSubModal.title}"</strong> (and any nested children) to another topic:
            </p>
            <select
              value={moveTargetTopicId}
              onChange={(e) => setMoveTargetTopicId(e.target.value)}
              className="w-full bg-[#040a16] border border-white/15 rounded-xl px-3 py-2.5 text-xs text-white outline-none"
            >
              <option value="">Select Destination Topic</option>
              {allLessons
                .filter((l) => l.id !== persistedLesson?.id)
                .map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.title} ({l.status})
                  </option>
                ))}
            </select>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setMoveSubModal(null)} className="px-3.5 py-2 text-xs text-gray-400 hover:text-white">
                Cancel
              </button>
              <button
                type="button"
                disabled={!moveTargetTopicId}
                onClick={() => void handleMoveSubtopicConfirmed()}
                className="px-4 py-2 rounded-xl bg-cyber-cyan text-cyber-bg text-xs font-bold disabled:opacity-40"
              >
                Move Subtopic
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Topic */}
      {confirmDeleteTopic && (
        <ConfirmModal
          title="Delete Topic Permanently?"
          message={`Deleting "${title || 'this topic'}" will permanently delete its content, all subtopics, and nested sections from the database.`}
          confirmLabel="Delete Topic"
          onCancel={() => setConfirmDeleteTopic(false)}
          onConfirm={() => void handleDeleteTopicConfirmed()}
        />
      )}

      {/* Confirm Delete Subtopic */}
      {confirmDeleteSub && (
        <ConfirmModal
          title="Delete Subtopic?"
          message={`Are you sure you want to delete "${confirmDeleteSub.title}" and any nested sections under it?`}
          confirmLabel="Delete Subtopic"
          onCancel={() => setConfirmDeleteSub(null)}
          onConfirm={() => void handleDeleteSubtopicConfirmed()}
        />
      )}

      {/* Confirm Unsaved Navigation */}
      {confirmLeaveModal && (
        <ConfirmModal
          title="Unsaved Changes"
          message="You have edits that have not been saved to the database yet. Leave without saving or stay to save?"
          confirmLabel="Discard & Leave"
          onCancel={() => setConfirmLeaveModal(false)}
          onConfirm={() => {
            setConfirmLeaveModal(false);
            setIsDirty(false);
            onDone();
          }}
        />
      )}
    </div>
  );
};

function AttachmentsBox({
  attachments,
  onAdd,
  onRemove,
}: {
  attachments: LessonAttachment[];
  onAdd: (att: LessonAttachment) => void;
  onRemove: (id: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [pct, setPct] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr(null);
    try {
      setPct(0);
      const uploaded = await uploadFileToStorage(file, 'auto', setPct);
      onAdd({
        id: uploaded.id,
        name: uploaded.originalName || file.name,
        url: uploaded.downloadURL,
        storagePath: uploaded.storagePath,
        mimeType: uploaded.mimeType,
        size: uploaded.size,
      });
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Upload failed.');
    } finally {
      setPct(null);
      e.target.value = '';
    }
  };

  return (
    <div className="rounded-xl border border-white/10 bg-[#040a16] p-4 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-gray-200 flex items-center gap-1.5">
          <Paperclip className="w-3.5 h-3.5 text-cyber-pink" /> Attachments &amp; Lab Files ({attachments.length})
        </span>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="text-xs font-semibold text-cyber-cyan hover:underline flex items-center gap-1"
        >
          <Upload className="w-3 h-3" /> Attach File (Gallery)
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.doc,.docx,.txt,.md,.csv,.zip,.pptx,.xlsx,image/*,video/*"
          className="hidden"
          onChange={handleUpload}
        />
      </div>
      {pct !== null && <div className="text-[11px] font-mono text-cyber-cyan">Uploading attachment: {pct}%</div>}
      {err && <div className="text-xs text-red-300">{err}</div>}
      {attachments.length === 0 ? (
        <p className="text-[11px] text-gray-500">Attach PDF manuals, cheat sheets, or lab files.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {attachments.map((att) => (
            <div key={att.id} className="flex items-center justify-between p-2.5 rounded-lg bg-white/5 border border-white/10">
              <div className="min-w-0">
                <a href={att.url} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-white hover:text-cyber-cyan truncate block">
                  {att.name}
                </a>
                <span className="text-[10px] font-mono text-gray-500">{formatBytes(att.size)}</span>
              </div>
              <button type="button" onClick={() => onRemove(att.id)} className="p-1 text-gray-400 hover:text-red-400">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ConfirmModal({
  title,
  message,
  confirmLabel,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[90] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#071022] border border-red-500/30 rounded-2xl p-5 space-y-4 shadow-2xl">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-base font-bold text-white">{title}</h3>
            <p className="text-xs text-gray-400 mt-1 leading-relaxed">{message}</p>
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="px-4 py-2 rounded-xl bg-white/5 text-xs font-semibold text-gray-300 hover:text-white">
            Cancel
          </button>
          <button type="button" onClick={onConfirm} className="px-4 py-2 rounded-xl bg-red-500 hover:bg-red-400 text-white text-xs font-bold">
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
