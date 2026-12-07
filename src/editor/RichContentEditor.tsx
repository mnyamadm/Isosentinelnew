import React, { useEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TextAlign from '@tiptap/extension-text-align';
import Highlight from '@tiptap/extension-highlight';
import LinkExtension from '@tiptap/extension-link';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import Placeholder from '@tiptap/extension-placeholder';
import { CharacterCount } from '@tiptap/extension-character-count';
import {
  AlertTriangle,
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Check,
  CheckSquare,
  ChevronsUpDown,
  Code,
  Dumbbell,
  Film,
  FolderOpen,
  HelpCircle,
  Highlighter,
  Image as ImageIcon,
  Indent,
  Info,
  Italic,
  Lightbulb,
  Link as LinkIcon,
  List,
  ListChecks,
  ListOrdered,
  ListTree,
  Minus,
  Outdent,
  Paperclip,
  Plus,
  Quote,
  Redo,
  ShieldAlert,
  Strikethrough,
  Table as TableIcon,
  Terminal,
  Trash2,
  Underline as UnderlineIcon,
  Undo,
} from 'lucide-react';
import {
  BackgroundColor,
  CalloutBlock,
  CodeBlockEnhanced,
  CollapsibleSection,
  Color,
  FigureBlock,
  FontFamily,
  FontSize,
  InlineBlockImage,
  LineHeight,
  QuizCheckBlock,
  TaskItem,
  TaskList,
  TextStyle,
  TypographySpacingExtension,
  VideoEmbedBlock,
} from './tiptapExtensions';
import { extractHeadingsFromHtml } from './SafeRichContent';
import { MediaItem, UploadFolder, estimateReadingTime, getTrustedVideoEmbedUrl, isSafeHttpUrl } from '../types/lms';
import { uploadFileToStorage } from '../services/lmsService';
import { cn } from '../lib/utils';

const FONT_FAMILIES = [
  { label: 'Space Grotesk', value: '"Space Grotesk", sans-serif' },
  { label: 'Inter', value: '"Inter", sans-serif' },
  { label: 'Plus Jakarta Sans', value: '"Plus Jakarta Sans", sans-serif' },
  { label: 'DM Sans', value: '"DM Sans", sans-serif' },
  { label: 'Source Serif 4', value: '"Source Serif 4", serif' },
  { label: 'JetBrains Mono', value: '"JetBrains Mono", monospace' },
  { label: 'IBM Plex Mono', value: '"IBM Plex Mono", monospace' },
];

const FONT_SIZES = ['13px', '14px', '16px', '18px', '20px', '24px', '28px'];
const FONT_WEIGHTS = [
  { label: 'Light (300)', value: '300' },
  { label: 'Regular (400)', value: '400' },
  { label: 'Medium (500)', value: '500' },
  { label: 'SemiBold (600)', value: '600' },
  { label: 'Bold (700)', value: '700' },
  { label: 'ExtraBold (800)', value: '800' },
];
const LINE_HEIGHTS = [
  { label: '1.25 Tight', value: '1.25' },
  { label: '1.5 Normal', value: '1.5' },
  { label: '1.75 Relaxed', value: '1.75' },
  { label: '2.0 Double', value: '2.0' },
];
const PARAGRAPH_SPACINGS = [
  { label: 'Compact (8px)', value: '8px' },
  { label: 'Normal (16px)', value: '16px' },
  { label: 'Relaxed (24px)', value: '24px' },
  { label: 'Spacious (32px)', value: '32px' },
];

export interface RichContentEditorProps {
  html: string;
  onChange: (html: string, json: Record<string, unknown>, stats: { words: number; chars: number; text: string }) => void;
  placeholder?: string;
  variant?: 'full' | 'compact';
  onOpenMediaPicker?: (onSelect: (item: MediaItem) => void, acceptKind?: 'image' | 'video' | 'document' | 'all') => void;
  onAttachmentUploaded?: (item: MediaItem) => void;
  uploadFolder?: UploadFolder;
  showTocBar?: boolean;
}

export const RichContentEditor = ({
  html,
  onChange,
  placeholder = 'Write structured cybersecurity notes, commands, examples, and labs...',
  variant = 'full',
  onOpenMediaPicker,
  onAttachmentUploaded,
  uploadFolder = 'auto',
  showTocBar = true,
}: RichContentEditorProps) => {
  const lastEmittedRef = useRef<string>(html);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [uploadErr, setUploadErr] = useState<string | null>(null);
  const [showLinkBox, setShowLinkBox] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [showImageUrlBox, setShowImageUrlBox] = useState(false);
  const [externalImageUrl, setExternalImageUrl] = useState('');
  const [externalImageAlt, setExternalImageAlt] = useState('');
  const [showVideoBox, setShowVideoBox] = useState(false);
  const [videoUrl, setVideoUrl] = useState('');
  const [videoTitle, setVideoTitle] = useState('');
  const [pendingExternalVideoUrl, setPendingExternalVideoUrl] = useState<string | null>(null);
  const [showInsertBlocks, setShowInsertBlocks] = useState(false);
  const [showTocPanel, setShowTocPanel] = useState(false);
  const [insertCaptionMode, setInsertCaptionMode] = useState(false);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3, 4] },
        codeBlock: false,
        link: false,
        underline: false,
      }),
      Underline,
      TextStyle,
      Color,
      BackgroundColor,
      FontFamily,
      FontSize,
      LineHeight,
      TypographySpacingExtension,
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      LinkExtension.configure({
        openOnClick: false,
        HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' },
      }),
      InlineBlockImage.configure({ inline: false }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      CodeBlockEnhanced,
      TaskList,
      TaskItem,
      CalloutBlock,
      CollapsibleSection,
      FigureBlock,
      VideoEmbedBlock,
      QuizCheckBlock,
      Placeholder.configure({ placeholder }),
      CharacterCount,
    ],
    content: html || '<p></p>',
    onUpdate: ({ editor: ed }) => {
      const nextHtml = ed.getHTML();
      lastEmittedRef.current = nextHtml;
      const text = ed.getText();
      const words = ed.storage.characterCount?.words?.() || 0;
      const chars = ed.storage.characterCount?.characters?.() || 0;
      onChange(nextHtml, ed.getJSON() as Record<string, unknown>, { words, chars, text });
    },
  });

  useEffect(() => {
    if (!editor) return;
    if (html !== lastEmittedRef.current) {
      lastEmittedRef.current = html;
      editor.commands.setContent(html || '<p></p>', { emitUpdate: false });
    }
  }, [html, editor]);

  const headings = useMemo(() => extractHeadingsFromHtml(html), [html]);

  if (!editor) return null;

  const wordCount = editor.storage.characterCount?.words?.() || 0;
  const charCount = editor.storage.characterCount?.characters?.() || 0;
  const readingTime = estimateReadingTime(editor.getText());
  const isInTable = editor.isActive('table');

  const insertBlockMediaAndContinue = (nodeContent: Record<string, unknown>) => {
    editor.chain().focus().insertContent([nodeContent, { type: 'paragraph' }]).run();
  };

  const handleImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadErr(null);
    try {
      setUploadPct(0);
      const uploaded = await uploadFileToStorage(file, 'cms-media', setUploadPct);
      if (insertCaptionMode) {
        insertBlockMediaAndContinue({
          type: 'figureBlock',
          attrs: {
            src: uploaded.downloadURL,
            alt: file.name,
            caption: file.name.replace(/\.[^.]+$/, ''),
          },
        });
      } else {
        insertBlockMediaAndContinue({
          type: 'image',
          attrs: {
            src: uploaded.downloadURL,
            alt: file.name,
          },
        });
      }
    } catch (err) {
      setUploadErr(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploadPct(null);
      setInsertCaptionMode(false);
      e.target.value = '';
    }
  };

  const handleDocFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadErr(null);
    try {
      setUploadPct(0);
      const uploaded = await uploadFileToStorage(file, uploadFolder, setUploadPct);
      onAttachmentUploaded?.(uploaded);
      if (uploaded.mimeType.startsWith('image/')) {
        insertBlockMediaAndContinue({
          type: 'image',
          attrs: { src: uploaded.downloadURL, alt: file.name },
        });
      } else if (uploaded.mimeType.startsWith('video/')) {
        insertBlockMediaAndContinue({
          type: 'videoEmbedBlock',
          attrs: { src: uploaded.downloadURL, title: file.name.replace(/\.[^.]+$/, '') },
        });
      } else {
        editor
          .chain()
          .focus()
          .insertContent([
            {
              type: 'paragraph',
              content: [
                {
                  type: 'text',
                  text: file.name,
                  marks: [{ type: 'link', attrs: { href: uploaded.downloadURL, target: '_blank', rel: 'noopener noreferrer' } }],
                },
              ],
            },
            { type: 'paragraph' },
          ])
          .run();
      }
    } catch (err) {
      setUploadErr(err instanceof Error ? err.message : 'File upload failed.');
    } finally {
      setUploadPct(null);
      e.target.value = '';
    }
  };

  const handleVideoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadErr(null);
    setPendingExternalVideoUrl(null);
    try {
      setUploadPct(0);
      const uploaded = await uploadFileToStorage(file, 'videos', setUploadPct);
      insertBlockMediaAndContinue({
        type: 'videoEmbedBlock',
        attrs: {
          src: uploaded.downloadURL,
          title: videoTitle.trim() || file.name.replace(/\.[^.]+$/, ''),
        },
      });
      setVideoUrl('');
      setVideoTitle('');
      setShowVideoBox(false);
    } catch (err) {
      setUploadErr(err instanceof Error ? err.message : 'Video upload failed.');
    } finally {
      setUploadPct(null);
      e.target.value = '';
    }
  };

  const applyLink = () => {
    const raw = linkUrl.trim();
    if (!raw) {
      editor.chain().focus().unsetLink().run();
      setShowLinkBox(false);
      return;
    }
    const normalized = !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw) && !raw.startsWith('/') ? `https://${raw}` : raw;
    if (!isSafeHttpUrl(normalized)) {
      setUploadErr('Invalid or unsafe link URL. Only HTTP(S) and uploaded paths are allowed.');
      return;
    }
    setUploadErr(null);
    editor.chain().focus().extendMarkRange('link').setLink({ href: normalized }).run();
    setLinkUrl('');
    setShowLinkBox(false);
  };

  const applyExternalImageUrl = () => {
    const raw = externalImageUrl.trim();
    if (!raw) {
      setUploadErr('Enter a valid HTTPS image URL.');
      return;
    }
    const normalized = !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw) && !raw.startsWith('/') ? `https://${raw}` : raw;
    if (!isSafeHttpUrl(normalized)) {
      setUploadErr('Invalid image URL. Only HTTP(S) or /uploads/ URLs are allowed.');
      return;
    }
    setUploadErr(null);
    insertBlockMediaAndContinue({
      type: 'figureBlock',
      attrs: {
        src: normalized,
        alt: externalImageAlt.trim() || 'Cybersecurity diagram',
        caption: externalImageAlt.trim(),
      },
    });
    setExternalImageUrl('');
    setExternalImageAlt('');
    setShowImageUrlBox(false);
  };

  const applyVideoEmbed = () => {
    const raw = videoUrl.trim();
    if (!raw) {
      setUploadErr('Enter a YouTube, Vimeo, or direct MP4/WebM/MOV/OGG video URL, or upload a video file.');
      return;
    }
    const candidate = !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw) && !raw.startsWith('/') ? `https://${raw}` : raw;
    const embed = getTrustedVideoEmbedUrl(candidate);
    if (embed.type === 'unsupported') {
      setPendingExternalVideoUrl(null);
      setUploadErr('Invalid or unsafe video URL. Use a YouTube, Vimeo, or direct MP4/WebM/MOV/OGG video link.');
      return;
    }
    if (embed.type === 'external') {
      setPendingExternalVideoUrl(embed.src);
      setUploadErr('This link is not an embeddable YouTube, Vimeo, or direct video file (.mp4/.webm/.ogg/.mov).');
      return;
    }
    setUploadErr(null);
    setPendingExternalVideoUrl(null);
    insertBlockMediaAndContinue({
      type: 'videoEmbedBlock',
      attrs: { src: candidate, title: videoTitle.trim() || 'Cybersecurity Demonstration' },
    });
    setVideoUrl('');
    setVideoTitle('');
    setShowVideoBox(false);
  };

  const insertPendingExternalVideoLink = () => {
    if (!pendingExternalVideoUrl || !isSafeHttpUrl(pendingExternalVideoUrl)) return;
    const label = videoTitle.trim() || pendingExternalVideoUrl;
    editor
      .chain()
      .focus()
      .insertContent([
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: label,
              marks: [
                {
                  type: 'link',
                  attrs: { href: pendingExternalVideoUrl, target: '_blank', rel: 'noopener noreferrer' },
                },
              ],
            },
          ],
        },
        { type: 'paragraph' },
      ])
      .run();
    setPendingExternalVideoUrl(null);
    setUploadErr(null);
    setVideoUrl('');
    setVideoTitle('');
    setShowVideoBox(false);
  };

  const currentHeadingVal = editor.isActive('heading', { level: 1 })
    ? 'h1'
    : editor.isActive('heading', { level: 2 })
    ? 'h2'
    : editor.isActive('heading', { level: 3 })
    ? 'h3'
    : editor.isActive('heading', { level: 4 })
    ? 'h4'
    : 'p';

  const setBlockHeading = (val: string) => {
    if (val === 'p') editor.chain().focus().setParagraph().run();
    else if (val === 'h1') editor.chain().focus().toggleHeading({ level: 1 }).run();
    else if (val === 'h2') editor.chain().focus().toggleHeading({ level: 2 }).run();
    else if (val === 'h3') editor.chain().focus().toggleHeading({ level: 3 }).run();
    else if (val === 'h4') editor.chain().focus().toggleHeading({ level: 4 }).run();
  };

  return (
    <div className="rounded-xl border border-white/10 bg-[#081020] overflow-hidden flex flex-col">
      {/* Primary Formatting Ribbon */}
      <div className="bg-[#0b152a] border-b border-white/10 p-2 flex flex-wrap items-center gap-1">
        <ToolBtn title="Undo" onClick={() => editor.chain().focus().undo().run()}>
          <Undo className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn title="Redo" onClick={() => editor.chain().focus().redo().run()}>
          <Redo className="w-3.5 h-3.5" />
        </ToolBtn>

        <RibbonSep />

        <select
          aria-label="Heading Style"
          value={currentHeadingVal}
          onChange={(e) => setBlockHeading(e.target.value)}
          className="bg-[#060d1d] border border-white/10 rounded-lg px-2 py-1 text-xs text-gray-200 outline-none"
        >
          <option value="p">Paragraph</option>
          <option value="h1">Heading 1</option>
          <option value="h2">Heading 2</option>
          <option value="h3">Heading 3</option>
          <option value="h4">Heading 4</option>
        </select>

        {variant === 'full' && (
          <>
            <select
              aria-label="Font Family"
              defaultValue=""
              onChange={(e) =>
                e.target.value
                  ? editor.chain().focus().setFontFamily(e.target.value).run()
                  : editor.chain().focus().unsetFontFamily().run()
              }
              className="bg-[#060d1d] border border-white/10 rounded-lg px-2 py-1 text-xs text-gray-200 outline-none max-w-[130px]"
            >
              <option value="">Default Font</option>
              {FONT_FAMILIES.map((f) => (
                <option key={f.label} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Font Size"
              defaultValue=""
              onChange={(e) =>
                e.target.value
                  ? editor.chain().focus().setFontSize(e.target.value).run()
                  : editor.chain().focus().unsetFontSize().run()
              }
              className="bg-[#060d1d] border border-white/10 rounded-lg px-1.5 py-1 text-xs text-gray-200 outline-none"
            >
              <option value="">Size</option>
              {FONT_SIZES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              aria-label="Font Weight"
              defaultValue=""
              onChange={(e) => editor.chain().focus().setFontWeight(e.target.value || null).run()}
              className="bg-[#060d1d] border border-white/10 rounded-lg px-1.5 py-1 text-xs text-gray-200 outline-none hidden xl:inline-block"
            >
              <option value="">Weight</option>
              {FONT_WEIGHTS.map((w) => (
                <option key={w.value} value={w.value}>
                  {w.label}
                </option>
              ))}
            </select>
          </>
        )}

        <RibbonSep />

        <ToolBtn title="Bold" active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()}>
          <Bold className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn title="Italic" active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()}>
          <Italic className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn title="Underline" active={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()}>
          <UnderlineIcon className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn title="Strikethrough" active={editor.isActive('strike')} onClick={() => editor.chain().focus().toggleStrike().run()}>
          <Strikethrough className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn
          title="Highlight Text"
          active={editor.isActive('highlight')}
          onClick={() => editor.chain().focus().toggleHighlight({ color: '#0e7490' }).run()}
        >
          <Highlighter className="w-3.5 h-3.5" />
        </ToolBtn>
        <input
          type="color"
          title="Text Color"
          defaultValue="#e2e8f0"
          onChange={(e) => editor.chain().focus().setColor(e.target.value).run()}
          className="w-6 h-6 rounded cursor-pointer bg-transparent border border-white/15"
        />

        <RibbonSep />

        <ToolBtn
          title="Align Left"
          active={editor.isActive({ textAlign: 'left' })}
          onClick={() => editor.chain().focus().setTextAlign('left').run()}
        >
          <AlignLeft className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn
          title="Align Center"
          active={editor.isActive({ textAlign: 'center' })}
          onClick={() => editor.chain().focus().setTextAlign('center').run()}
        >
          <AlignCenter className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn
          title="Align Right"
          active={editor.isActive({ textAlign: 'right' })}
          onClick={() => editor.chain().focus().setTextAlign('right').run()}
        >
          <AlignRight className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn
          title="Justify"
          active={editor.isActive({ textAlign: 'justify' })}
          onClick={() => editor.chain().focus().setTextAlign('justify').run()}
        >
          <AlignJustify className="w-3.5 h-3.5" />
        </ToolBtn>

        {variant === 'full' && (
          <>
            <select
              aria-label="Line Spacing"
              defaultValue=""
              onChange={(e) =>
                e.target.value
                  ? editor.chain().focus().setLineHeight(e.target.value).run()
                  : editor.chain().focus().unsetLineHeight().run()
              }
              className="bg-[#060d1d] border border-white/10 rounded-lg px-1.5 py-1 text-[11px] text-gray-300 outline-none hidden lg:inline-block"
              title="Line Spacing"
            >
              <option value="">Line Height</option>
              {LINE_HEIGHTS.map((lh) => (
                <option key={lh.value} value={lh.value}>
                  {lh.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Paragraph Spacing"
              defaultValue=""
              onChange={(e) => editor.chain().focus().setParagraphSpacing(e.target.value || null).run()}
              className="bg-[#060d1d] border border-white/10 rounded-lg px-1.5 py-1 text-[11px] text-gray-300 outline-none hidden xl:inline-block"
              title="Paragraph Spacing"
            >
              <option value="">Para Gap</option>
              {PARAGRAPH_SPACINGS.map((ps) => (
                <option key={ps.value} value={ps.value}>
                  {ps.label}
                </option>
              ))}
            </select>
          </>
        )}

        <RibbonSep />

        <ToolBtn title="Bullet List" active={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()}>
          <List className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn title="Numbered List" active={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
          <ListOrdered className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn title="Interactive Checklist" active={editor.isActive('taskList')} onClick={() => editor.chain().focus().toggleTaskList().run()}>
          <CheckSquare className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn
          title="Nest List Item"
          onClick={() => {
            if (editor.isActive('taskItem')) editor.chain().focus().sinkListItem('taskItem').run();
            else editor.chain().focus().sinkListItem('listItem').run();
          }}
        >
          <Indent className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn
          title="Outdent List Item"
          onClick={() => {
            if (editor.isActive('taskItem')) editor.chain().focus().liftListItem('taskItem').run();
            else editor.chain().focus().liftListItem('listItem').run();
          }}
        >
          <Outdent className="w-3.5 h-3.5" />
        </ToolBtn>

        <RibbonSep />

        <ToolBtn title="Blockquote" active={editor.isActive('blockquote')} onClick={() => editor.chain().focus().toggleBlockquote().run()}>
          <Quote className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn
          title="Syntax Code Block"
          active={editor.isActive('codeBlock')}
          onClick={() => editor.chain().focus().toggleCodeBlockEnhanced({ language: 'bash', terminal: false }).run()}
        >
          <Code className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn
          title="Terminal Command Block"
          active={false}
          onClick={() => editor.chain().focus().toggleCodeBlockEnhanced({ language: 'bash', terminal: true }).run()}
        >
          <Terminal className="w-3.5 h-3.5 text-cyber-cyan" />
        </ToolBtn>
        <ToolBtn
          title="Insert Table"
          active={isInTable}
          onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
        >
          <TableIcon className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn title="Horizontal Divider" onClick={() => editor.chain().focus().setHorizontalRule().run()}>
          <Minus className="w-3.5 h-3.5" />
        </ToolBtn>

        <RibbonSep />

        <ToolBtn title="Insert Link" active={editor.isActive('link')} onClick={() => setShowLinkBox(!showLinkBox)}>
          <LinkIcon className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn
          title="Upload Image"
          onClick={() => {
            setInsertCaptionMode(false);
            imageInputRef.current?.click();
          }}
        >
          <ImageIcon className="w-3.5 h-3.5 text-cyber-cyan" />
        </ToolBtn>
        {onOpenMediaPicker && (
          <ToolBtn
            title="Pick Image from Media Library"
            onClick={() =>
              onOpenMediaPicker((item) => {
                insertBlockMediaAndContinue({
                  type: 'figureBlock',
                  attrs: {
                    src: item.downloadURL,
                    alt: item.originalName || item.fileName,
                    caption: '',
                  },
                });
              }, 'image')
            }
          >
            <FolderOpen className="w-3.5 h-3.5 text-cyber-cyan" />
          </ToolBtn>
        )}
        <ToolBtn
          title="Insert Image URL (CDN / External)"
          active={showImageUrlBox}
          onClick={() => setShowImageUrlBox(!showImageUrlBox)}
        >
          <Plus className="w-3 h-3 text-emerald-400" />
        </ToolBtn>
        {variant === 'full' && (
          <>
            <ToolBtn
              title="Insert or Upload Video"
              active={showVideoBox}
              onClick={() => {
                setShowVideoBox(!showVideoBox);
                if (showVideoBox) {
                  setUploadErr(null);
                  setPendingExternalVideoUrl(null);
                }
              }}
            >
              <Film className="w-3.5 h-3.5 text-sky-400" />
            </ToolBtn>
            <ToolBtn title="Attach Document Link" onClick={() => docInputRef.current?.click()}>
              <Paperclip className="w-3.5 h-3.5 text-cyber-pink" />
            </ToolBtn>
          </>
        )}

        {variant === 'full' && (
          <div className="relative ml-auto flex items-center gap-1.5">
            {showTocBar && (
              <ToolBtn title="Toggle Auto Table of Contents" active={showTocPanel} onClick={() => setShowTocPanel(!showTocPanel)}>
                <ListTree className="w-3.5 h-3.5" />
              </ToolBtn>
            )}
            <button
              type="button"
              onClick={() => setShowInsertBlocks(!showInsertBlocks)}
              className={cn(
                'px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition',
                showInsertBlocks
                  ? 'bg-cyber-cyan text-cyber-bg border-cyber-cyan'
                  : 'bg-white/5 border-white/10 text-gray-200 hover:border-cyber-cyan/40'
              )}
            >
              <Plus className="w-3.5 h-3.5" /> Insert Block
            </button>

            {showInsertBlocks && (
              <div className="absolute right-0 top-full mt-2 w-60 rounded-xl bg-[#071022] border border-white/15 shadow-2xl p-1.5 z-40 space-y-0.5">
                <BlockMenuBtn
                  icon={Info}
                  color="text-cyber-cyan"
                  label="Callout / Key Concept"
                  onClick={() => {
                    editor.chain().focus().insertCalloutBlock({ variant: 'info', title: 'Key Concept' }).run();
                    setShowInsertBlocks(false);
                  }}
                />
                <BlockMenuBtn
                  icon={AlertTriangle}
                  color="text-amber-400"
                  label="Security Warning Box"
                  onClick={() => {
                    editor.chain().focus().insertCalloutBlock({ variant: 'warning', title: 'Security Warning' }).run();
                    setShowInsertBlocks(false);
                  }}
                />
                <BlockMenuBtn
                  icon={ShieldAlert}
                  color="text-red-400"
                  label="Important Rule Box"
                  onClick={() => {
                    editor.chain().focus().insertCalloutBlock({ variant: 'important', title: 'Critical Rule' }).run();
                    setShowInsertBlocks(false);
                  }}
                />
                <BlockMenuBtn
                  icon={Lightbulb}
                  color="text-emerald-400"
                  label="Best Practice Tip"
                  onClick={() => {
                    editor.chain().focus().insertCalloutBlock({ variant: 'tip', title: 'Defender Tip' }).run();
                    setShowInsertBlocks(false);
                  }}
                />
                <BlockMenuBtn
                  icon={ListChecks}
                  color="text-sky-400"
                  label="Step-by-Step Instructions"
                  onClick={() => {
                    editor.chain().focus().insertCalloutBlock({ variant: 'steps', title: 'Step-by-Step Procedure' }).run();
                    setShowInsertBlocks(false);
                  }}
                />
                <BlockMenuBtn
                  icon={Dumbbell}
                  color="text-cyber-pink"
                  label="Practical Exercise"
                  onClick={() => {
                    editor.chain().focus().insertCalloutBlock({ variant: 'exercise', title: 'Hands-On Exercise' }).run();
                    setShowInsertBlocks(false);
                  }}
                />
                <BlockMenuBtn
                  icon={ChevronsUpDown}
                  color="text-gray-300"
                  label="Collapsible Accordion"
                  onClick={() => {
                    editor.chain().focus().insertCollapsibleSection({ title: 'Show Detailed Walkthrough' }).run();
                    setShowInsertBlocks(false);
                  }}
                />
                <BlockMenuBtn
                  icon={HelpCircle}
                  color="text-cyber-cyan"
                  label="Knowledge Check Quiz"
                  onClick={() => {
                    editor.chain().focus().insertQuizCheckBlock().run();
                    setShowInsertBlocks(false);
                  }}
                />
              </div>
            )}
          </div>
        )}

        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleImageFile}
        />
        <input
          ref={docInputRef}
          type="file"
          accept=".pdf,.doc,.docx,.txt,.md,.csv,.zip,.pptx,.xlsx,image/*,video/*"
          className="hidden"
          onChange={handleDocFile}
        />
        <input
          ref={videoInputRef}
          type="file"
          accept="video/*,.mp4,.mov,.m4v,.webm,.ogg,.3gp,.mkv"
          className="hidden"
          onChange={handleVideoFile}
        />
      </div>

      {/* Contextual Table Bar */}
      {isInTable && (
        <div className="bg-cyber-cyan/5 border-b border-cyber-cyan/20 px-3 py-1.5 flex flex-wrap items-center gap-2 text-[11px]">
          <span className="font-mono text-cyber-cyan uppercase">Table Controls:</span>
          <button type="button" onClick={() => editor.chain().focus().addRowAfter().run()} className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/10 text-gray-200">+ Row</button>
          <button type="button" onClick={() => editor.chain().focus().deleteRow().run()} className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/10 text-gray-200">- Row</button>
          <button type="button" onClick={() => editor.chain().focus().addColumnAfter().run()} className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/10 text-gray-200">+ Column</button>
          <button type="button" onClick={() => editor.chain().focus().deleteColumn().run()} className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/10 text-gray-200">- Column</button>
          <button type="button" onClick={() => editor.chain().focus().deleteTable().run()} className="px-2 py-0.5 rounded bg-red-500/15 text-red-300 flex items-center gap-1 ml-auto">
            <Trash2 className="w-3 h-3" /> Delete Table
          </button>
        </div>
      )}

      {/* Link Drawer */}
      {showLinkBox && (
        <div className="bg-black/50 border-b border-white/10 px-3 py-2 flex flex-wrap items-center gap-2">
          <input
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://owasp.org/www-project-top-ten/"
            className="flex-1 min-w-[200px] bg-black/50 border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white outline-none focus:border-cyber-cyan"
          />
          <button type="button" onClick={applyLink} className="px-3 py-1.5 rounded-lg bg-cyber-cyan text-cyber-bg text-xs font-bold flex items-center gap-1">
            <Check className="w-3.5 h-3.5" /> Apply Link
          </button>
          <button type="button" onClick={() => setShowLinkBox(false)} className="text-xs text-gray-400 hover:text-white px-2">
            Cancel
          </button>
        </div>
      )}

      {/* External Image URL Drawer */}
      {showImageUrlBox && (
        <div className="bg-black/50 border-b border-white/10 px-3 py-2 flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={externalImageAlt}
            onChange={(e) => setExternalImageAlt(e.target.value)}
            placeholder="Caption / Alt text (optional)"
            className="w-48 bg-black/50 border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white outline-none focus:border-cyber-cyan"
          />
          <input
            type="url"
            value={externalImageUrl}
            onChange={(e) => setExternalImageUrl(e.target.value)}
            placeholder="https://... (External Image URL or /uploads/...)"
            className="flex-1 min-w-[200px] bg-black/50 border border-white/10 rounded-lg px-3 py-1.5 text-xs font-mono text-white outline-none focus:border-cyber-cyan"
          />
          <button type="button" onClick={applyExternalImageUrl} className="px-3 py-1.5 rounded-lg bg-cyber-cyan text-cyber-bg text-xs font-bold flex items-center gap-1">
            <Check className="w-3.5 h-3.5" /> Insert Image
          </button>
          <button type="button" onClick={() => setShowImageUrlBox(false)} className="text-xs text-gray-400 hover:text-white px-2">
            Cancel
          </button>
        </div>
      )}

      {/* Video Embed Drawer */}
      {showVideoBox && (
        <div className="bg-black/50 border-b border-white/10 px-3 py-2.5 flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={videoTitle}
            onChange={(e) => setVideoTitle(e.target.value)}
            placeholder="Video Title (e.g. Firewall Rules Walkthrough)"
            className="w-52 bg-black/50 border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white outline-none focus:border-cyber-cyan"
          />
          <input
            type="text"
            value={videoUrl}
            onChange={(e) => {
              setVideoUrl(e.target.value);
              if (uploadErr) setUploadErr(null);
              if (pendingExternalVideoUrl) setPendingExternalVideoUrl(null);
            }}
            placeholder="YouTube, Vimeo, or direct MP4/WebM/MOV URL"
            className="flex-1 min-w-[200px] bg-black/50 border border-white/10 rounded-lg px-3 py-1.5 text-xs font-mono text-white outline-none focus:border-cyber-cyan"
          />
          <button
            type="button"
            onClick={() => videoInputRef.current?.click()}
            className="px-3 py-1.5 rounded-lg bg-white/10 border border-white/15 text-xs font-semibold text-sky-300 hover:bg-white/15"
          >
            Upload Video (Gallery)
          </button>
          {onOpenMediaPicker && (
            <button
              type="button"
              onClick={() =>
                onOpenMediaPicker((item) => {
                  setUploadErr(null);
                  setPendingExternalVideoUrl(null);
                  insertBlockMediaAndContinue({
                    type: 'videoEmbedBlock',
                    attrs: {
                      src: item.downloadURL,
                      title: videoTitle.trim() || item.originalName || item.fileName,
                    },
                  });
                  setVideoUrl('');
                  setVideoTitle('');
                  setShowVideoBox(false);
                }, 'video')
              }
              className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs text-gray-200 hover:bg-white/10"
            >
              Media Library
            </button>
          )}
          <button type="button" onClick={applyVideoEmbed} className="px-3 py-1.5 rounded-lg bg-cyber-cyan text-cyber-bg text-xs font-bold">
            Embed URL
          </button>
          <button
            type="button"
            onClick={() => {
              setShowVideoBox(false);
              setUploadErr(null);
              setPendingExternalVideoUrl(null);
            }}
            className="text-xs text-gray-400 hover:text-white px-2"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Upload Feedback */}
      {uploadPct !== null && (
        <div className="px-4 py-2 bg-cyber-cyan/10 border-b border-cyber-cyan/20">
          <div className="flex justify-between text-[11px] font-mono text-cyber-cyan mb-1">
            <span>Uploading file to server storage...</span>
            <span>{uploadPct}%</span>
          </div>
          <div className="w-full h-1 bg-white/10 rounded-full overflow-hidden">
            <div className="h-full bg-cyber-cyan transition-all" style={{ width: `${uploadPct}%` }} />
          </div>
        </div>
      )}
      {uploadErr && (
        <div className="px-4 py-2 bg-red-500/10 border-b border-red-500/20 text-xs text-red-300 flex flex-wrap items-center justify-between gap-2">
          <span>{uploadErr}</span>
          {pendingExternalVideoUrl && (
            <button
              type="button"
              onClick={insertPendingExternalVideoLink}
              className="px-2.5 py-1 rounded-md bg-white/10 border border-white/20 text-cyber-cyan font-semibold hover:bg-white/15"
            >
              Insert Safe External Link Instead
            </button>
          )}
        </div>
      )}

      {/* Main Editor + Optional Auto TOC */}
      <div className="flex flex-1 min-h-0">
        <div className={cn('flex-1 p-4 md:p-6 bg-[#060d1b] tiptap-word-canvas', variant === 'compact' && 'compact-canvas p-3 md:p-4')}>
          <div className={cn('mx-auto bg-[#0a1326] border border-white/10 rounded-xl shadow-inner', variant === 'compact' ? 'p-4' : 'p-6 md:p-8')}>
            <EditorContent editor={editor} />
          </div>
        </div>

        {showTocPanel && variant === 'full' && (
          <div className="w-56 border-l border-white/10 bg-[#050b17] p-3 overflow-y-auto hidden lg:block">
            <div className="text-[10px] font-mono uppercase tracking-wider text-cyber-cyan mb-2.5">Auto Table of Contents</div>
            {headings.length === 0 ? (
              <p className="text-[11px] text-gray-500">Add H1-H4 headings to generate section outline.</p>
            ) : (
              <div className="space-y-1.5">
                {headings.map((h) => (
                  <div
                    key={h.id}
                    className={cn(
                      'text-xs text-gray-300 truncate',
                      h.level === 2 && 'pl-2 text-gray-300',
                      h.level === 3 && 'pl-4 text-gray-400',
                      h.level === 4 && 'pl-6 text-gray-500'
                    )}
                    title={h.text}
                  >
                    {h.text}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Metrics Footer */}
      <div className="px-4 py-1.5 bg-[#050b17] border-t border-white/10 flex items-center justify-between text-[11px] font-mono tabular-nums text-gray-400">
        <span>
          Words: {wordCount} · Chars: {charCount} · Reading Time: ~{readingTime}
        </span>
        <span>H1-H4 · Prism Code · Safe HTML</span>
      </div>
    </div>
  );
};

function ToolBtn({
  children,
  onClick,
  active,
  title,
}: {
  children: React.ReactNode;
  onClick: () => void;
  active?: boolean;
  title: string;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={cn(
        'p-1.5 rounded-lg transition text-gray-300 hover:bg-white/10 hover:text-white',
        active && 'bg-cyber-cyan/20 text-cyber-cyan border border-cyber-cyan/30'
      )}
    >
      {children}
    </button>
  );
}

function RibbonSep() {
  return <div className="w-px h-4 bg-white/10 mx-0.5" />;
}

function BlockMenuBtn({
  icon: Icon,
  color,
  label,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  color: string;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full px-2.5 py-2 rounded-lg text-left text-xs text-gray-200 hover:bg-white/10 flex items-center gap-2 transition"
    >
      <Icon className={cn('w-3.5 h-3.5 shrink-0', color)} />
      <span>{label}</span>
    </button>
  );
}
