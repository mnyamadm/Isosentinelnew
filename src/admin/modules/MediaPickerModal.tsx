import React, { useEffect, useRef, useState } from 'react';
import { Check, FileText, Film, Image as ImageIcon, Link2, Loader2, Search, Upload, X } from 'lucide-react';
import { MediaItem, UploadFolder, formatBytes } from '../../types/lms';
import { fetchAllMedia, registerExternalMedia, uploadFileToStorage } from '../../services/lmsService';
import { cn } from '../../lib/utils';

interface MediaPickerModalProps {
  open: boolean;
  onClose: () => void;
  onSelect: (item: MediaItem) => void;
  acceptKind?: 'image' | 'video' | 'document' | 'all';
  defaultUploadFolder?: UploadFolder;
  title?: string;
}

export const MediaPickerModal = ({
  open,
  onClose,
  onSelect,
  acceptKind = 'image',
  defaultUploadFolder,
  title = 'Select Media Asset',
}: MediaPickerModalProps) => {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [kindTab, setKindTab] = useState<'all' | 'image' | 'video' | 'document'>('all');
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [showExternalForm, setShowExternalForm] = useState(false);
  const [externalUrl, setExternalUrl] = useState('');
  const [externalTitle, setExternalTitle] = useState('');
  const [savingExternal, setSavingExternal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const resolvedUploadFolder: UploadFolder =
    defaultUploadFolder ||
    (acceptKind === 'image'
      ? 'cms-media'
      : acceptKind === 'video'
      ? 'videos'
      : acceptKind === 'document'
      ? 'lesson-docs'
      : 'auto');

  const acceptAttr =
    acceptKind === 'image'
      ? 'image/*'
      : acceptKind === 'video'
      ? 'video/*,.mp4,.mov,.m4v,.webm,.ogg,.3gp,.mkv'
      : acceptKind === 'document'
      ? '.pdf,.doc,.docx,.txt,.md,.csv,.zip,.pptx,.xlsx,image/*'
      : 'image/*,video/*,.pdf,.doc,.docx,.txt,.md,.csv,.zip,.pptx,.xlsx';

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchAllMedia();
      setItems(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load media library.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      setKindTab(acceptKind === 'all' ? 'all' : acceptKind);
      void load();
    }
  }, [open, acceptKind]);

  if (!open) return null;

  const filtered = items.filter((item) => {
    const isImage = item.mimeType.startsWith('image/');
    const isVideo = item.mimeType.startsWith('video/');
    const isDoc = !isImage && !isVideo;

    const effectiveKind = acceptKind === 'all' ? kindTab : acceptKind;
    const matchesKind =
      effectiveKind === 'all' ||
      (effectiveKind === 'image' && isImage) ||
      (effectiveKind === 'video' && isVideo) ||
      (effectiveKind === 'document' && isDoc);

    const matchesQuery =
      !search.trim() ||
      (item.originalName || item.fileName).toLowerCase().includes(search.trim().toLowerCase());
    return matchesKind && matchesQuery;
  });

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      setUploadPct(0);
      const uploaded = await uploadFileToStorage(file, resolvedUploadFolder, setUploadPct);
      setItems((prev) => [uploaded, ...prev]);
      onSelect(uploaded);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploadPct(null);
      e.target.value = '';
    }
  };

  const handleAddExternal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!externalUrl.trim()) return;
    setError(null);
    setSavingExternal(true);
    try {
      const resolvedKind =
        acceptKind === 'all' ? (kindTab === 'all' ? undefined : kindTab) : acceptKind;
      const saved = await registerExternalMedia({
        url: externalUrl.trim(),
        originalName: externalTitle.trim() || undefined,
        kind: resolvedKind,
        folder: resolvedUploadFolder === 'auto' ? undefined : resolvedUploadFolder,
      });
      setItems((prev) => [saved, ...prev]);
      setExternalUrl('');
      setExternalTitle('');
      setShowExternalForm(false);
      onSelect(saved);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to register external URL.');
    } finally {
      setSavingExternal(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-3xl max-h-[85vh] bg-[#071022] border border-white/15 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-white">{title}</h3>
            <p className="text-xs text-gray-400">
              Pick an existing asset, upload a small image, or attach an external Drive/YouTube/CDN URL
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/10">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 border-b border-white/10 space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search media library..."
                className="w-full bg-black/40 border border-white/10 rounded-xl pl-9 pr-3 py-2 text-xs text-white outline-none focus:border-cyber-cyan"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowExternalForm((prev) => !prev)}
              className="px-3 py-2 rounded-xl bg-white/5 border border-white/15 hover:border-cyber-cyan/50 text-cyber-cyan text-xs font-semibold flex items-center gap-1.5"
            >
              <Link2 className="w-3.5 h-3.5" /> Add External URL
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="px-3.5 py-2 rounded-xl bg-cyber-cyan text-cyber-bg text-xs font-bold flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" /> Upload from Gallery
            </button>
            <input
              ref={fileRef}
              type="file"
              accept={acceptAttr}
              className="hidden"
              onChange={handleUpload}
            />
          </div>

          {showExternalForm && (
            <form onSubmit={handleAddExternal} className="p-3 rounded-xl bg-black/40 border border-cyber-cyan/30 flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={externalTitle}
                onChange={(e) => setExternalTitle(e.target.value)}
                placeholder="Display Title (optional)"
                className="w-44 bg-[#071022] border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white outline-none focus:border-cyber-cyan"
              />
              <input
                type="url"
                required
                value={externalUrl}
                onChange={(e) => setExternalUrl(e.target.value)}
                placeholder="https://... (Image, PDF/Drive Link, or YouTube/Vimeo)"
                className="flex-1 min-w-[200px] bg-[#071022] border border-white/10 rounded-lg px-3 py-1.5 text-xs font-mono text-white outline-none focus:border-cyber-cyan"
              />
              <button
                type="submit"
                disabled={savingExternal}
                className="px-3 py-1.5 rounded-lg bg-cyber-cyan text-cyber-bg text-xs font-bold disabled:opacity-50"
              >
                {savingExternal ? 'Saving...' : 'Attach URL'}
              </button>
            </form>
          )}

          {acceptKind === 'all' && (
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'image', 'video', 'document'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setKindTab(tab)}
                  className={cn(
                    'px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize border transition',
                    kindTab === tab
                      ? 'bg-cyber-cyan/15 border-cyber-cyan/40 text-cyber-cyan'
                      : 'bg-white/[0.03] border-white/10 text-gray-400 hover:text-white'
                  )}
                >
                  {tab === 'all' ? 'All Files' : `${tab}s`}
                </button>
              ))}
            </div>
          )}
        </div>

        {uploadPct !== null && (
          <div className="px-4 py-2 bg-cyber-cyan/10 border-b border-cyber-cyan/20">
            <div className="flex justify-between text-[11px] font-mono text-cyber-cyan mb-1">
              <span>Uploading asset...</span>
              <span>{uploadPct}%</span>
            </div>
            <div className="w-full h-1 bg-white/10 rounded-full overflow-hidden">
              <div className="h-full bg-cyber-cyan transition-all" style={{ width: `${uploadPct}%` }} />
            </div>
          </div>
        )}

        {error && <div className="mx-4 mt-3 p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">{error}</div>}

        <div className="p-4 overflow-y-auto flex-1">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center text-xs text-gray-400 gap-2">
              <Loader2 className="w-5 h-5 text-cyber-cyan animate-spin" />
              Loading Media Library...
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-xs text-gray-500">
              No matching files found. Click "Upload from Gallery" above to add one.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {filtered.map((item) => {
                const isImage = item.mimeType.startsWith('image/');
                const isVideo = item.mimeType.startsWith('video/');
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelect(item);
                      onClose();
                    }}
                    className="group text-left rounded-xl border border-white/10 bg-white/[0.03] hover:border-cyber-cyan/60 p-2.5 transition flex flex-col gap-2"
                  >
                    {isImage ? (
                      <img
                        src={item.downloadURL}
                        alt={item.originalName || item.fileName}
                        className="w-full h-28 object-cover rounded-lg border border-white/10 bg-black/40"
                      />
                    ) : isVideo ? (
                      <div className="w-full h-28 rounded-lg bg-black/60 border border-white/10 flex flex-col items-center justify-center text-sky-400 gap-1">
                        <Film className="w-7 h-7" />
                        <span className="text-[10px] font-mono uppercase">Video File</span>
                      </div>
                    ) : (
                      <div className="w-full h-28 rounded-lg bg-white/5 border border-white/10 flex flex-col items-center justify-center text-cyber-cyan gap-1">
                        <FileText className="w-7 h-7" />
                        <span className="text-[10px] font-mono uppercase">Document</span>
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate flex items-center gap-1">
                        {isImage && <ImageIcon className="w-3 h-3 text-cyber-cyan shrink-0" />}
                        {isVideo && <Film className="w-3 h-3 text-sky-400 shrink-0" />}
                        {!isImage && !isVideo && <FileText className="w-3 h-3 text-cyber-pink shrink-0" />}
                        <span className="truncate">{item.originalName || item.fileName}</span>
                      </div>
                      <div className="text-[10px] font-mono text-gray-500 mt-0.5 flex items-center justify-between">
                        <span>{formatBytes(item.size)}</span>
                        <span className={cn('text-cyber-cyan opacity-0 group-hover:opacity-100 flex items-center gap-0.5')}>
                          <Check className="w-3 h-3" /> Use
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
