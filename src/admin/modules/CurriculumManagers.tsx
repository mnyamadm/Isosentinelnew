import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Copy,
  Edit,
  ExternalLink,
  EyeOff,
  FileText,
  FolderTree,
  GraduationCap,
  Layers,
  Loader2,
  Plus,
  Search,
  Send,
  Trash2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useContent } from '../../context/ContentContext';
import {
  Category,
  Course,
  CourseStatus,
  DifficultyLevel,
  Lesson,
  PublishStatus,
  TopicSearchResult,
  formatDateTimeReadable,
  slugify,
} from '../../types/lms';
import {
  deleteCategorySafe,
  deleteCourse,
  deleteLessonRecord,
  duplicateLesson,
  saveCategory,
  saveCourse,
  saveLesson,
  searchTopics,
} from '../../services/lmsService';
import { TopicStudio } from './TopicStudio';
import { cn } from '../../lib/utils';

export const CategoriesManager = () => {
  const { categories } = useContent();
  const [editing, setEditing] = useState<Partial<Category> | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const openNew = () =>
    setEditing({ name: '', slug: '', description: '', icon: 'Shield', color: 'cyber-cyan', displayOrder: categories.length, status: 'active' });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.name?.trim()) return;
    setSaving(true);
    setMsg(null);
    try {
      await saveCategory(
        {
          ...editing,
          slug: editing.slug?.trim() || slugify(editing.name),
        },
        !editing.id
      );
      setEditing(null);
      setMsg('Category saved.');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Failed to save category.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setMsg(null);
    try {
      await deleteCategorySafe(id);
      setMsg('Category removed.');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Unable to delete category.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <FolderTree className="w-5 h-5 text-cyber-cyan" /> Categories Manager
          </h2>
          <p className="text-xs text-gray-400">Create and organize custom curriculum pillars displayed across ISOSENTINEL.</p>
        </div>
        <button onClick={openNew} className="px-4 py-2 rounded-xl bg-cyber-cyan text-cyber-bg text-xs font-bold flex items-center gap-1.5">
          <Plus className="w-4 h-4" /> New Category
        </button>
      </div>

      {msg && <div className="p-3 rounded-xl bg-cyber-cyan/10 border border-cyber-cyan/30 text-xs text-cyber-cyan">{msg}</div>}

      {editing && (
        <form onSubmit={handleSave} className="glass border border-cyber-cyan/30 rounded-2xl p-6 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input
              required
              placeholder="Category Name"
              value={editing.name || ''}
              onChange={(e) => setEditing({ ...editing, name: e.target.value, slug: editing.id ? editing.slug : slugify(e.target.value) })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyber-cyan"
            />
            <input
              placeholder="Slug"
              value={editing.slug || ''}
              onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm font-mono text-gray-300 outline-none focus:border-cyber-cyan"
            />
            <select
              value={editing.status || 'active'}
              onChange={(e) => setEditing({ ...editing, status: e.target.value as 'active' | 'inactive' })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
            >
              <option value="active" className="bg-cyber-bg">Active (Visible)</option>
              <option value="inactive" className="bg-cyber-bg">Inactive (Hidden)</option>
            </select>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input
              placeholder="Icon Name (Shield, Network, Terminal, Cpu, Lock)"
              value={editing.icon || 'Shield'}
              onChange={(e) => setEditing({ ...editing, icon: e.target.value })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white outline-none"
            />
            <select
              value={editing.color || 'cyber-cyan'}
              onChange={(e) => setEditing({ ...editing, color: e.target.value })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white outline-none"
            >
              <option value="cyber-cyan" className="bg-cyber-bg">Cyber Cyan</option>
              <option value="cyber-pink" className="bg-cyber-bg">Cyber Pink</option>
              <option value="emerald-400" className="bg-cyber-bg">Emerald</option>
            </select>
            <input
              type="number"
              placeholder="Display Order"
              value={editing.displayOrder ?? 0}
              onChange={(e) => setEditing({ ...editing, displayOrder: Number(e.target.value) })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white outline-none"
            />
          </div>
          <textarea
            rows={2}
            placeholder="Category Description"
            value={editing.description || ''}
            onChange={(e) => setEditing({ ...editing, description: e.target.value })}
            className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white outline-none"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 text-xs text-gray-400">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-cyber-cyan text-cyber-bg text-xs font-bold">
              {saving ? 'Saving...' : 'Save Category'}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {categories.map((cat) => (
          <div key={cat.id} className="glass border border-white/10 rounded-2xl p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-mono text-cyber-cyan">{cat.status}</span>
                <span className="text-[11px] font-mono text-gray-500">#{cat.displayOrder}</span>
              </div>
              <h3 className="text-base font-bold text-white">{cat.name}</h3>
              <p className="text-xs text-gray-400 mt-1 line-clamp-2">{cat.description}</p>
            </div>
            <div className="flex items-center justify-end gap-2 mt-4 pt-3 border-t border-white/5">
              <button onClick={() => setEditing(cat)} className="p-2 rounded-lg bg-white/5 hover:text-cyber-cyan">
                <Edit className="w-4 h-4" />
              </button>
              <button onClick={() => handleDelete(cat.id)} className="p-2 rounded-lg bg-white/5 hover:text-red-400">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const CoursesManager = () => {
  const { courses, categories } = useContent();
  const [editing, setEditing] = useState<Partial<Course> | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const openNew = () =>
    setEditing({
      title: '',
      slug: '',
      shortDescription: '',
      description: '',
      categoryIds: categories[0] ? [categories[0].id] : [],
      difficulty: 'Beginner',
      estimatedDuration: '4 Hours',
      language: 'English',
      displayOrder: courses.length,
      status: 'draft',
    });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.title?.trim()) return;
    setSaving(true);
    setMsg(null);
    try {
      await saveCourse(
        {
          ...editing,
          slug: editing.slug?.trim() || slugify(editing.title),
        },
        !editing.id
      );
      setEditing(null);
      setMsg('Course saved.');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Failed to save course.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-cyber-cyan" /> Courses Manager
          </h2>
          <p className="text-xs text-gray-400">Create multi-module security courses and map them to categories.</p>
        </div>
        <button onClick={openNew} className="px-4 py-2 rounded-xl bg-cyber-cyan text-cyber-bg text-xs font-bold flex items-center gap-1.5">
          <Plus className="w-4 h-4" /> New Course
        </button>
      </div>

      {msg && <div className="p-3 rounded-xl bg-cyber-cyan/10 border border-cyber-cyan/30 text-xs text-cyber-cyan">{msg}</div>}

      {editing && (
        <form onSubmit={handleSave} className="glass border border-cyber-cyan/30 rounded-2xl p-6 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input
              required
              placeholder="Course Title"
              value={editing.title || ''}
              onChange={(e) => setEditing({ ...editing, title: e.target.value, slug: editing.id ? editing.slug : slugify(e.target.value) })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyber-cyan"
            />
            <select
              value={editing.difficulty || 'Beginner'}
              onChange={(e) => setEditing({ ...editing, difficulty: e.target.value as DifficultyLevel })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
            >
              <option value="Beginner" className="bg-cyber-bg">Beginner</option>
              <option value="Intermediate" className="bg-cyber-bg">Intermediate</option>
              <option value="Advanced" className="bg-cyber-bg">Advanced</option>
              <option value="Expert" className="bg-cyber-bg">Expert</option>
            </select>
            <select
              value={editing.status || 'draft'}
              onChange={(e) => setEditing({ ...editing, status: e.target.value as CourseStatus })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
            >
              <option value="draft" className="bg-cyber-bg">Draft</option>
              <option value="published" className="bg-cyber-bg">Published</option>
              <option value="archived" className="bg-cyber-bg">Archived</option>
            </select>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input
              placeholder="Short Description"
              value={editing.shortDescription || ''}
              onChange={(e) => setEditing({ ...editing, shortDescription: e.target.value })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white outline-none"
            />
            <input
              placeholder="Estimated Duration (e.g., 6 Hours)"
              value={editing.estimatedDuration || '4 Hours'}
              onChange={(e) => setEditing({ ...editing, estimatedDuration: e.target.value })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white outline-none"
            />
          </div>
          <textarea
            rows={3}
            placeholder="Full Course Syllabus Description"
            value={editing.description || ''}
            onChange={(e) => setEditing({ ...editing, description: e.target.value })}
            className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white outline-none"
          />
          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => {
              const selected = (editing.categoryIds || []).includes(cat.id);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    const prev = editing.categoryIds || [];
                    setEditing({
                      ...editing,
                      categoryIds: selected ? prev.filter((x) => x !== cat.id) : [...prev, cat.id],
                    });
                  }}
                  className={cn(
                    'px-3 py-1 rounded-full text-xs border transition',
                    selected ? 'bg-cyber-cyan text-cyber-bg border-cyber-cyan font-bold' : 'bg-white/5 border-white/10 text-gray-400'
                  )}
                >
                  {cat.name}
                </button>
              );
            })}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 text-xs text-gray-400">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-cyber-cyan text-cyber-bg text-xs font-bold">
              {saving ? 'Saving...' : 'Save Course'}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {courses.map((course) => (
          <div key={course.id} className="glass border border-white/10 rounded-2xl p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-mono text-cyber-cyan">{course.status}</span>
                <span className="text-[11px] font-mono text-gray-500">{course.difficulty} · {course.estimatedDuration}</span>
              </div>
              <h3 className="text-base font-bold text-white">{course.title}</h3>
              <p className="text-xs text-gray-400 mt-1 line-clamp-2">{course.shortDescription || course.description}</p>
            </div>
            <div className="flex items-center justify-end gap-2 mt-4 pt-3 border-t border-white/5">
              <button onClick={() => setEditing(course)} className="p-2 rounded-lg bg-white/5 hover:text-cyber-cyan">
                <Edit className="w-4 h-4" />
              </button>
              <button onClick={() => deleteCourse(course.id)} className="p-2 rounded-lg bg-white/5 hover:text-red-400">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const LessonsManager = ({ onEditLesson }: { onEditLesson: (lesson: Lesson | null) => void }) => {
  const { categories, rawLessons } = useContent();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PublishStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState('');
  const [recentDays, setRecentDays] = useState<number>(0);
  const [sortBy, setSortBy] = useState<'updated_desc' | 'created_desc' | 'published_desc' | 'title_asc' | 'status'>('updated_desc');
  const [page, setPage] = useState(1);

  const [result, setResult] = useState<TopicSearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Lesson | null>(null);

  const runSearch = useCallback(async () => {
    setLoading(true);
    try {
      const res = await searchTopics({
        scope: 'all',
        q: search.trim() || undefined,
        status: statusFilter,
        categoryId: categoryFilter || undefined,
        difficulty: difficultyFilter || undefined,
        recentDays: recentDays > 0 ? recentDays : undefined,
        sort: sortBy,
        page,
        limit: 12,
      });
      setResult(res);
    } catch {
      setResult(null);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, categoryFilter, difficultyFilter, recentDays, sortBy, page]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void runSearch();
    }, 180);
    return () => window.clearTimeout(t);
  }, [runSearch, rawLessons]);

  const items = result?.items || [];
  const totalPages = result?.totalPages || 1;
  const totalCount = result?.total ?? items.length;

  const handleDuplicate = async (lesson: Lesson) => {
    setActionMsg(null);
    try {
      const cloned = await duplicateLesson(lesson.id);
      setActionMsg(`Duplicated "${lesson.title}" as "${cloned.title}" (Draft).`);
      await runSearch();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'Duplicate failed.');
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!confirmDelete) return;
    const target = confirmDelete;
    setConfirmDelete(null);
    try {
      await deleteLessonRecord(target.id);
      setActionMsg(`Deleted topic "${target.title}".`);
      await runSearch();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <FileText className="w-5 h-5 text-cyber-cyan" /> Topics &amp; Subtopics Registry
          </h2>
          <p className="text-xs text-gray-400">
            Search across topic titles, subtopic titles, tags, categories, and body content.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onEditLesson(null)}
          className="px-4 py-2.5 rounded-xl bg-cyber-cyan text-cyber-bg text-xs font-bold flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> New Topic in Studio
        </button>
      </div>

      {actionMsg && (
        <div className="p-3 rounded-xl bg-cyber-cyan/10 border border-cyber-cyan/30 text-xs text-cyber-cyan flex justify-between">
          <span>{actionMsg}</span>
          <button type="button" onClick={() => setActionMsg(null)} className="text-[10px] uppercase">Dismiss</button>
        </div>
      )}

      {/* Search, Filter & Sort Toolbar */}
      <div className="rounded-2xl bg-[#071022] border border-white/10 p-4 space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search topic title, subtopic title, tag, or note content..."
              className="w-full bg-[#040a16] border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white outline-none focus:border-cyber-cyan"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as typeof sortBy);
              setPage(1);
            }}
            className="bg-[#040a16] border border-white/10 rounded-xl px-3 py-2.5 text-xs text-gray-200 outline-none"
          >
            <option value="updated_desc">Sort: Recently Updated</option>
            <option value="created_desc">Sort: Recently Created</option>
            <option value="published_desc">Sort: Recently Published</option>
            <option value="title_asc">Sort: Title (A-Z)</option>
            <option value="status">Sort: Status</option>
          </select>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as typeof statusFilter);
              setPage(1);
            }}
            className="bg-[#040a16] border border-white/10 rounded-xl px-3 py-2 text-xs text-gray-200 outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="published">Published Only</option>
            <option value="draft">Drafts Only</option>
            <option value="unpublished">Unpublished Only</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="bg-[#040a16] border border-white/10 rounded-xl px-3 py-2 text-xs text-gray-200 outline-none"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={difficultyFilter}
            onChange={(e) => {
              setDifficultyFilter(e.target.value);
              setPage(1);
            }}
            className="bg-[#040a16] border border-white/10 rounded-xl px-3 py-2 text-xs text-gray-200 outline-none"
          >
            <option value="">All Difficulties</option>
            <option value="Beginner">Beginner</option>
            <option value="Intermediate">Intermediate</option>
            <option value="Advanced">Advanced</option>
            <option value="Expert">Expert</option>
          </select>

          <select
            value={recentDays}
            onChange={(e) => {
              setRecentDays(Number(e.target.value));
              setPage(1);
            }}
            className="bg-[#040a16] border border-white/10 rounded-xl px-3 py-2 text-xs text-gray-200 outline-none"
          >
            <option value={0}>Any Updated Date</option>
            <option value={1}>Updated Last 24h</option>
            <option value={7}>Updated Last 7 Days</option>
            <option value={30}>Updated Last 30 Days</option>
          </select>
        </div>
      </div>

      {/* Results List */}
      <div className="space-y-3">
        {loading && items.length === 0 ? (
          <div className="rounded-2xl bg-[#071022] border border-white/10 p-10 text-center text-xs text-gray-400 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-cyber-cyan" /> Searching database...
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl bg-[#071022] border border-white/10 p-10 text-center text-xs text-gray-500">
            No topics match your current search or filter criteria.
          </div>
        ) : (
          items.map((lesson) => {
            const catName = categories.find((c) => c.id === lesson.categoryId)?.name || lesson.categoryId;
            return (
              <div
                key={lesson.id}
                className="rounded-2xl bg-[#071022] border border-white/10 hover:border-white/20 p-4 flex flex-wrap items-center justify-between gap-4 transition"
              >
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  {lesson.coverImage ? (
                    <img
                      src={lesson.coverImage}
                      alt={lesson.title}
                      className="w-16 h-12 rounded-lg object-cover border border-white/10 shrink-0 hidden sm:block"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-lg bg-cyber-cyan/10 border border-cyber-cyan/20 flex items-center justify-center text-cyber-cyan shrink-0 hidden sm:flex">
                      <FileText className="w-5 h-5" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono mb-1">
                      <span
                        className={cn(
                          'capitalize font-bold',
                          lesson.status === 'published'
                            ? 'text-emerald-400'
                            : lesson.status === 'unpublished'
                            ? 'text-gray-400'
                            : 'text-amber-400'
                        )}
                      >
                        {lesson.status}
                      </span>
                      <span className="text-gray-600">·</span>
                      <span className="text-cyber-cyan">{catName}</span>
                      <span className="text-gray-600">·</span>
                      <span className="text-gray-400 inline-flex items-center gap-1 tabular-nums">
                        <Layers className="w-3 h-3" /> {lesson.subtopicCount || 0} subtopics
                      </span>
                      <span className="text-gray-600">·</span>
                      <span className="text-gray-500 tabular-nums">{formatDateTimeReadable(lesson.updatedAt)}</span>
                    </div>

                    <h4 className="text-sm font-bold text-white truncate">{lesson.title}</h4>
                    <p className="text-xs text-gray-400 line-clamp-1 mt-0.5">{lesson.description || lesson.subtitle || 'No summary added'}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void saveLesson(
                        { id: lesson.id, status: lesson.status === 'published' ? 'unpublished' : 'published' },
                        false
                      ).then(() => void runSearch())
                    }
                    className={cn(
                      'px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 border transition',
                      lesson.status === 'published'
                        ? 'bg-amber-500/10 border-amber-500/30 text-amber-300 hover:bg-amber-500/20'
                        : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20'
                    )}
                  >
                    {lesson.status === 'published' ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" /> Unpublish
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" /> Publish
                      </>
                    )}
                  </button>

                  {lesson.status === 'published' && (
                    <Link
                      to={`/notes/${lesson.slug || lesson.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 rounded-lg bg-white/5 hover:text-cyber-cyan"
                      title="Open live public topic"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleDuplicate(lesson)}
                    className="p-2 rounded-lg bg-white/5 hover:text-cyber-cyan"
                    title="Duplicate topic"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onEditLesson(lesson)}
                    className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-cyber-cyan/15 hover:text-cyber-cyan text-xs font-semibold flex items-center gap-1"
                  >
                    <Edit className="w-3.5 h-3.5" /> Open in Studio
                  </button>

                  <button
                    type="button"
                    onClick={() => setConfirmDelete(lesson)}
                    className="p-2 rounded-lg bg-white/5 hover:text-red-400"
                    title="Delete topic"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Pagination Bar */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2 text-xs text-gray-400">
          <span className="font-mono tabular-nums">
            Showing page {page} of {totalPages} ({totalCount} topics)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 disabled:opacity-40 hover:text-white"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 disabled:opacity-40 hover:text-white"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Delete Topic Confirmation Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-[90] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#071022] border border-red-500/30 rounded-2xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-base font-bold text-white">Delete Topic Permanently?</h3>
                <p className="text-xs text-gray-400 mt-1">
                  This will permanently remove <strong className="text-white">"{confirmDelete.title}"</strong> and all its subtopics and revision snapshots.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmDelete(null)} className="px-4 py-2 rounded-xl bg-white/5 text-xs text-gray-300">
                Cancel
              </button>
              <button type="button" onClick={() => void handleDeleteConfirmed()} className="px-4 py-2 rounded-xl bg-red-500 text-white text-xs font-bold">
                Delete Topic
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const NotesEditorWorkspace = ({
  lesson,
  onDone,
  onLessonChanged,
  onDirtyChange,
}: {
  lesson: Lesson | null;
  onDone: () => void;
  onLessonChanged?: (saved: Lesson) => void;
  onDirtyChange?: (dirty: boolean) => void;
}) => {
  const { categories, courses, rawLessons } = useContent();
  return (
    <TopicStudio
      lesson={lesson}
      allLessons={rawLessons}
      categories={categories}
      courses={courses}
      onDone={onDone}
      onLessonChanged={onLessonChanged}
      onDirtyChange={onDirtyChange}
    />
  );
};
