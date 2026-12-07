import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Copy,
  Edit,
  Eye,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Link2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  Video as VideoIcon,
  X,
} from 'lucide-react';
import { MediaItem, PublishStatus, UploadFolder, VideoItem, formatBytes } from '../../types/lms';
import {
  deleteMediaRecord,
  deleteVideo,
  registerExternalMedia,
  renameMediaItem,
  replaceMediaFile,
  saveVideo,
  uploadFileToStorage,
} from '../../services/lmsService';
import { useContent } from '../../context/ContentContext';
import { cn } from '../../lib/utils';

export const LibraryManager = ({
  mode,
  media,
  onReload,
}: {
  mode: 'documents' | 'media';
  media: MediaItem[];
  onReload: () => Promise<void>;
}) => {
  const uploadTarget: UploadFolder = mode === 'documents' ? 'lesson-docs' : 'auto';
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [showExternalForm, setShowExternalForm] = useState(false);
  const [extUrl, setExtUrl] = useState('');
  const [extName, setExtName] = useState('');
  const [extKind, setExtKind] = useState<'image' | 'document' | 'video'>(mode === 'documents' ? 'document' : 'image');
  const [savingExt, setSavingExt] = useState(false);
  const [previewItem, setPreviewItem] = useState<MediaItem | null>(null);
  const [renamingItem, setRenamingItem] = useState<MediaItem | null>(null);
  const [renameText, setRenameText] = useState('');
  const [replacingItem, setReplacingItem] = useState<MediaItem | null>(null);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<MediaItem | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);

  const items = (
    mode === 'documents'
      ? media.filter((m) => m.folder === 'lesson-docs')
      : media
  ).filter((m) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      (m.originalName || m.fileName).toLowerCase().includes(q) ||
      m.mimeType.toLowerCase().includes(q)
    );
  });

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setSuccess(null);
    try {
      setUploadPct(0);
      await uploadFileToStorage(file, uploadTarget, setUploadPct);
      await onReload();
      setSuccess(`Uploaded "${file.name}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploadPct(null);
      e.target.value = '';
    }
  };

  const handleReplaceFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const target = replacingItem;
    setReplacingItem(null);
    e.target.value = '';
    if (!file || !target) return;
    setError(null);
    setSuccess(null);
    try {
      setUploadPct(0);
      await replaceMediaFile(target.id, file, target.folder, setUploadPct);
      await onReload();
      setSuccess(`Replaced "${target.originalName || target.fileName}" cleanly.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Replace failed.');
    } finally {
      setUploadPct(null);
    }
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingItem || !renameText.trim()) return;
    setError(null);
    try {
      await renameMediaItem(renamingItem.id, renameText.trim());
      setRenamingItem(null);
      await onReload();
      setSuccess('Asset renamed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rename failed.');
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!confirmDeleteItem) return;
    const target = confirmDeleteItem;
    setConfirmDeleteItem(null);
    try {
      await deleteMediaRecord(target);
      await onReload();
      setSuccess(`Deleted "${target.originalName || target.fileName}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleAddExternalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extUrl.trim()) return;
    setError(null);
    setSuccess(null);
    setSavingExt(true);
    try {
      const saved = await registerExternalMedia({
        url: extUrl.trim(),
        originalName: extName.trim() || undefined,
        kind: mode === 'documents' ? 'document' : extKind,
        folder: mode === 'documents' ? 'lesson-docs' : undefined,
      });
      setExtUrl('');
      setExtName('');
      setShowExternalForm(false);
      await onReload();
      setSuccess(`Registered external URL "${saved.originalName || saved.fileName}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register external URL.');
    } finally {
      setSavingExt(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            {mode === 'documents' ? <FileSpreadsheet className="w-5 h-5 text-cyber-cyan" /> : <ImageIcon className="w-5 h-5 text-cyber-cyan" />}
            {mode === 'documents' ? 'Lesson Documents Vault' : 'Media & Asset Library'}
          </h2>
          <p className="text-xs text-gray-400">
            {mode === 'documents'
              ? 'Attach external PDF/DOCX guides (Google Drive, Dropbox, OneDrive, CDN) or small local assets.'
              : 'Upload small images locally or register external CDN/Drive/YouTube asset links for InfinityFree compatibility.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowExternalForm((v) => !v)}
            className="px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 hover:border-cyber-cyan/50 text-cyber-cyan text-xs font-bold flex items-center gap-1.5"
          >
            <Link2 className="w-4 h-4" /> Add External URL
          </button>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="px-4 py-2.5 rounded-xl bg-cyber-cyan text-cyber-bg text-xs font-bold flex items-center gap-1.5"
          >
            <Upload className="w-4 h-4" /> {mode === 'documents' ? 'Upload Document' : 'Upload File (Gallery)'}
          </button>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={
            mode === 'documents'
              ? '.pdf,.doc,.docx,.txt,.md,.csv,.zip,.pptx,.xlsx,image/*'
              : 'image/*,video/*,.pdf,.doc,.docx,.txt,.md,.csv,.zip,.pptx,.xlsx'
          }
          className="hidden"
          onChange={handleUpload}
        />
        <input ref={replaceInputRef} type="file" className="hidden" onChange={handleReplaceFile} />
      </div>

      {showExternalForm && (
        <form onSubmit={handleAddExternalSubmit} className="glass border border-cyber-cyan/30 rounded-2xl p-4 flex flex-wrap items-center gap-3">
          {mode !== 'documents' && (
            <select
              value={extKind}
              onChange={(e) => setExtKind(e.target.value as 'image' | 'document' | 'video')}
              className="bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none"
            >
              <option value="image" className="bg-cyber-bg">Image URL</option>
              <option value="document" className="bg-cyber-bg">Document / PDF URL</option>
              <option value="video" className="bg-cyber-bg">Video URL</option>
            </select>
          )}
          <input
            type="text"
            value={extName}
            onChange={(e) => setExtName(e.target.value)}
            placeholder="Title (e.g., Network Defense Lab PDF)"
            className="w-56 bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-cyber-cyan"
          />
          <input
            type="url"
            required
            value={extUrl}
            onChange={(e) => setExtUrl(e.target.value)}
            placeholder="https://... (Google Drive, Dropbox, CDN, YouTube)"
            className="flex-1 min-w-[220px] bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs font-mono text-white outline-none focus:border-cyber-cyan"
          />
          <button
            type="submit"
            disabled={savingExt}
            className="px-4 py-2 rounded-xl bg-cyber-cyan text-cyber-bg text-xs font-bold disabled:opacity-50"
          >
            {savingExt ? 'Saving...' : 'Save URL'}
          </button>
        </form>
      )}

      <div className="relative">
        <Search className="w-4 h-4 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search files by name or MIME type..."
          className="w-full bg-[#071022] border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white outline-none focus:border-cyber-cyan"
        />
      </div>

      {error && <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">{error}</div>}
      {success && <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">{success}</div>}

      {uploadPct !== null && (
        <div className="glass border border-cyber-cyan/30 rounded-xl p-3">
          <div className="flex justify-between text-xs font-mono text-cyber-cyan mb-1">
            <span>Uploading media asset...</span>
            <span>{uploadPct}%</span>
          </div>
          <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
            <div className="h-full bg-cyber-cyan transition-all" style={{ width: `${uploadPct}%` }} />
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <div className="glass border border-white/10 rounded-2xl p-10 text-center text-xs text-gray-500">
          No {mode === 'documents' ? 'lesson documents' : 'media files'} match your view yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((item) => {
            const isImage = item.mimeType.startsWith('image/');
            const isVideo = item.mimeType.startsWith('video/');
            const isPdf = item.mimeType === 'application/pdf';
            return (
              <div key={item.id} className="rounded-2xl bg-[#071022] border border-white/10 p-4 flex flex-col justify-between gap-3">
                {isImage ? (
                  <button
                    type="button"
                    onClick={() => setPreviewItem(item)}
                    className="relative group block w-full h-36 rounded-xl overflow-hidden border border-white/10 bg-black/40"
                  >
                    <img src={item.downloadURL} alt={item.originalName || item.fileName} className="w-full h-full object-cover" />
                    <span className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-xs font-semibold text-white gap-1">
                      <Eye className="w-4 h-4" /> Preview
                    </span>
                  </button>
                ) : isVideo ? (
                  <button
                    type="button"
                    onClick={() => setPreviewItem(item)}
                    className="relative group block w-full h-36 rounded-xl overflow-hidden border border-white/10 bg-black"
                  >
                    <video src={item.downloadURL} muted playsInline className="w-full h-full object-cover" />
                    <span className="absolute inset-0 bg-black/50 flex items-center justify-center text-xs font-semibold text-white gap-1.5">
                      <VideoIcon className="w-4 h-4 text-cyber-cyan" /> Preview Video
                    </span>
                  </button>
                ) : (
                  <div className="h-24 rounded-xl bg-white/[0.03] border border-white/10 flex items-center justify-between px-4">
                    <FileText className="w-7 h-7 text-cyber-cyan" />
                    {(isPdf || item.mimeType.startsWith('text/')) && (
                      <button
                        type="button"
                        onClick={() => setPreviewItem(item)}
                        className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-gray-200 flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" /> Preview
                      </button>
                    )}
                  </div>
                )}

                <div>
                  <div className="text-xs font-bold text-white truncate">{item.originalName || item.fileName}</div>
                  <div className="text-[11px] font-mono text-gray-500 mt-0.5 truncate">
                    {item.sourceType === 'external'
                      ? `${item.externalProvider || 'External Link'} · ${item.mimeType}`
                      : `${formatBytes(item.size)} · ${item.mimeType}`}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-white/5 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(item.downloadURL);
                      setCopiedId(item.id);
                      setTimeout(() => setCopiedId(null), 1500);
                    }}
                    className="text-xs font-semibold text-cyber-cyan flex items-center gap-1"
                  >
                    <Copy className="w-3.5 h-3.5" /> {copiedId === item.id ? 'Copied' : 'Copy URL'}
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingItem(item);
                        setRenameText(item.originalName || item.fileName);
                      }}
                      className="p-1.5 rounded-lg bg-white/5 hover:text-white text-gray-400"
                      title="Rename file"
                    >
                      <Edit className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReplacingItem(item);
                        replaceInputRef.current?.click();
                      }}
                      className="p-1.5 rounded-lg bg-white/5 hover:text-cyber-cyan text-gray-400"
                      title="Replace file"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteItem(item)}
                      className="p-1.5 rounded-lg bg-white/5 hover:text-red-400 text-gray-400"
                      title="Delete file"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Preview Modal */}
      {previewItem && (
        <div className="fixed inset-0 z-[85] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-4xl max-h-[90vh] bg-[#071022] border border-white/15 rounded-2xl overflow-hidden flex flex-col">
            <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
              <div className="min-w-0">
                <div className="text-sm font-bold text-white truncate">{previewItem.originalName || previewItem.fileName}</div>
                <div className="text-[11px] font-mono text-gray-400">
                  {previewItem.mimeType} · {formatBytes(previewItem.size)}
                </div>
              </div>
              <button type="button" onClick={() => setPreviewItem(null)} className="p-1.5 text-gray-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 flex-1 overflow-auto flex items-center justify-center bg-black/50">
              {previewItem.mimeType.startsWith('image/') ? (
                <img src={previewItem.downloadURL} alt={previewItem.originalName || previewItem.fileName} className="max-h-[75vh] object-contain rounded-lg" />
              ) : previewItem.mimeType.startsWith('video/') ? (
                <video src={previewItem.downloadURL} controls autoPlay className="w-full max-h-[72vh] rounded-lg bg-black" />
              ) : (
                <iframe src={previewItem.downloadURL} title={previewItem.fileName} className="w-full h-[70vh] rounded-lg bg-white" />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Rename Modal */}
      {renamingItem && (
        <div className="fixed inset-0 z-[85] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleRenameSubmit} className="w-full max-w-md bg-[#071022] border border-white/15 rounded-2xl p-5 space-y-4">
            <h3 className="text-base font-bold text-white">Rename Asset</h3>
            <input
              autoFocus
              type="text"
              required
              value={renameText}
              onChange={(e) => setRenameText(e.target.value)}
              className="w-full bg-[#040a16] border border-white/15 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none focus:border-cyber-cyan"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRenamingItem(null)} className="px-4 py-2 text-xs text-gray-400">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-cyber-cyan text-cyber-bg text-xs font-bold">
                Save Name
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Delete Modal */}
      {confirmDeleteItem && (
        <div className="fixed inset-0 z-[90] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#071022] border border-red-500/30 rounded-2xl p-5 space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-base font-bold text-white">Delete Uploaded File?</h3>
                <p className="text-xs text-gray-400 mt-1">
                  Deleting <strong className="text-white">"{confirmDeleteItem.originalName || confirmDeleteItem.fileName}"</strong> removes it from disk storage. Any topic embedding its URL will no longer load it.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmDeleteItem(null)} className="px-4 py-2 rounded-xl bg-white/5 text-xs text-gray-300">
                Cancel
              </button>
              <button type="button" onClick={() => void handleDeleteConfirmed()} className="px-4 py-2 rounded-xl bg-red-500 text-white text-xs font-bold">
                Delete File
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const VideosManager = () => {
  const { videos, categories, courses } = useContent();
  const [editing, setEditing] = useState<Partial<VideoItem> | null>(null);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const videoFileRef = useRef<HTMLInputElement>(null);

  const openNew = () =>
    setEditing({
      title: '',
      description: '',
      categoryId: categories[0]?.id || '',
      courseId: '',
      videoUrl: '',
      thumbnailUrl: '',
      duration: '12:00',
      tags: [],
      displayOrder: videos.length,
      status: 'draft',
    });

  const handleVideoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editing) return;
    setMsg(null);
    try {
      setUploadPct(0);
      const uploaded = await uploadFileToStorage(file, 'videos', setUploadPct);
      setEditing({ ...editing, videoUrl: uploaded.downloadURL, storagePath: uploaded.storagePath });
      setMsg('Video file uploaded to Local Server Storage.');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Video upload failed.');
    } finally {
      setUploadPct(null);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.title?.trim() || !editing.videoUrl?.trim()) {
      setMsg('Title and Video URL are required.');
      return;
    }
    setSaving(true);
    setMsg(null);
    try {
      await saveVideo(editing, !editing.id);
      setEditing(null);
      setMsg('Video saved.');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Failed to save video.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <VideoIcon className="w-5 h-5 text-cyber-cyan" /> Tutorial Videos Manager
          </h2>
          <p className="text-xs text-gray-400">
            Embed YouTube, Vimeo, or external CDN video links (recommended for InfinityFree shared hosting).
          </p>
        </div>
        <button onClick={openNew} className="px-4 py-2 rounded-xl bg-cyber-cyan text-cyber-bg text-xs font-bold flex items-center gap-1.5">
          <Plus className="w-4 h-4" /> Add Tutorial Video
        </button>
      </div>

      {msg && <div className="p-3 rounded-xl bg-cyber-cyan/10 border border-cyber-cyan/30 text-xs text-cyber-cyan">{msg}</div>}

      {editing && (
        <form onSubmit={handleSave} className="glass border border-cyber-cyan/30 rounded-2xl p-6 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input
              required
              placeholder="Video Title"
              value={editing.title || ''}
              onChange={(e) => setEditing({ ...editing, title: e.target.value })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyber-cyan"
            />
            <select
              value={editing.categoryId || ''}
              onChange={(e) => setEditing({ ...editing, categoryId: e.target.value })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
            >
              <option value="">Select Category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id} className="bg-cyber-bg">{c.name}</option>
              ))}
            </select>
            <select
              value={editing.status || 'draft'}
              onChange={(e) => setEditing({ ...editing, status: e.target.value as PublishStatus })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
            >
              <option value="draft" className="bg-cyber-bg">Draft</option>
              <option value="published" className="bg-cyber-bg">Published</option>
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2 flex gap-2">
              <input
                required
                placeholder="YouTube, Vimeo, or Uploaded MP4 URL (/uploads/...)"
                value={editing.videoUrl || ''}
                onChange={(e) => setEditing({ ...editing, videoUrl: e.target.value })}
                className="flex-grow bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white outline-none"
              />
              <button
                type="button"
                onClick={() => videoFileRef.current?.click()}
                className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-cyber-cyan hover:bg-white/10 whitespace-nowrap"
              >
                Upload Video
              </button>
              <input ref={videoFileRef} type="file" accept="video/*,.mp4,.mov,.m4v,.webm,.ogg,.3gp,.mkv" className="hidden" onChange={handleVideoFileUpload} />
            </div>
            <input
              placeholder="Duration (e.g., 14:30)"
              value={editing.duration || '12:00'}
              onChange={(e) => setEditing({ ...editing, duration: e.target.value })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white outline-none"
            />
          </div>

          {uploadPct !== null && (
            <div className="text-xs font-mono text-cyber-cyan">Uploading video: {uploadPct}%</div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input
              placeholder="Thumbnail Image URL (Optional)"
              value={editing.thumbnailUrl || ''}
              onChange={(e) => setEditing({ ...editing, thumbnailUrl: e.target.value })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white outline-none"
            />
            <select
              value={editing.courseId || ''}
              onChange={(e) => setEditing({ ...editing, courseId: e.target.value })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white outline-none"
            >
              <option value="">Standalone Tutorial</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id} className="bg-cyber-bg">{c.title}</option>
              ))}
            </select>
          </div>

          <textarea
            rows={2}
            placeholder="Video description..."
            value={editing.description || ''}
            onChange={(e) => setEditing({ ...editing, description: e.target.value })}
            className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white outline-none"
          />

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 text-xs text-gray-400">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-cyber-cyan text-cyber-bg text-xs font-bold">
              {saving ? 'Saving...' : 'Save Video'}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {videos.map((v) => (
          <div key={v.id} className="glass border border-white/10 rounded-2xl p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className={cn('text-[11px] font-mono', v.status === 'published' ? 'text-emerald-300' : 'text-amber-300')}>
                  {v.status}
                </span>
                <span className="text-[11px] font-mono text-gray-500">{v.duration}</span>
              </div>
              <h4 className="text-sm font-bold text-white">{v.title}</h4>
              <p className="text-xs text-gray-400 mt-1 line-clamp-2">{v.description}</p>
            </div>
            <div className="flex items-center justify-end gap-2 mt-4 pt-3 border-t border-white/5">
              <button onClick={() => setEditing(v)} className="p-2 rounded-lg bg-white/5 hover:text-cyber-cyan">
                <Edit className="w-4 h-4" />
              </button>
              <button onClick={() => deleteVideo(v.id)} className="p-2 rounded-lg bg-white/5 hover:text-red-400">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
