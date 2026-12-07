import React, { useState } from 'react';
import {
  Extension,
  Node,
  NodeViewContent,
  NodeViewProps,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  mergeAttributes,
} from '@tiptap/react';
import {
  BackgroundColor,
  Color,
  FontFamily,
  FontSize,
  LineHeight,
  TextStyle,
} from '@tiptap/extension-text-style';
import ImageExtension from '@tiptap/extension-image';
import {
  AlertTriangle,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ClipboardCopy,
  CornerDownLeft,
  Dumbbell,
  ExternalLink,
  Film,
  HelpCircle,
  Info,
  Lightbulb,
  ListChecks,
  Plus,
  ShieldAlert,
  Square,
  Terminal,
  Trash2,
} from 'lucide-react';
import {
  VideoAspectRatioOption,
  VideoWidthOption,
  getTrustedVideoEmbedUrl,
  isSafeHttpUrl,
  normalizeVideoAspectRatio,
  normalizeVideoWidth,
} from '../types/lms';
import { cn } from '../lib/utils';

export { BackgroundColor, Color, FontFamily, FontSize, LineHeight, TextStyle };

export const CYBER_CODE_LANGUAGES = [
  { id: 'bash', label: 'Bash / Linux Shell' },
  { id: 'python', label: 'Python' },
  { id: 'powershell', label: 'PowerShell' },
  { id: 'javascript', label: 'JavaScript' },
  { id: 'typescript', label: 'TypeScript' },
  { id: 'sql', label: 'SQL' },
  { id: 'markup', label: 'HTML / XML' },
  { id: 'css', label: 'CSS' },
  { id: 'json', label: 'JSON' },
  { id: 'yaml', label: 'YAML' },
  { id: 'c', label: 'C' },
  { id: 'cpp', label: 'C++' },
  { id: 'java', label: 'Java' },
  { id: 'plaintext', label: 'Plain Text' },
] as const;

export type CalloutVariant = 'info' | 'warning' | 'important' | 'tip' | 'steps' | 'exercise';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    typographySpacing: {
      setFontWeight: (weight: string | null) => ReturnType;
      setParagraphSpacing: (spacing: string | null) => ReturnType;
    };
    taskListExt: {
      toggleTaskList: () => ReturnType;
    };
    codeBlockEnhanced: {
      setCodeBlockEnhanced: (attrs?: { language?: string; terminal?: boolean; filename?: string }) => ReturnType;
      toggleCodeBlockEnhanced: (attrs?: { language?: string; terminal?: boolean; filename?: string }) => ReturnType;
    };
    calloutBlock: {
      insertCalloutBlock: (attrs?: { variant?: CalloutVariant; title?: string }) => ReturnType;
    };
    collapsibleSection: {
      insertCollapsibleSection: (attrs?: { title?: string; open?: boolean }) => ReturnType;
    };
    figureBlock: {
      insertFigureBlock: (attrs: { src: string; alt?: string; caption?: string }) => ReturnType;
    };
    videoEmbedBlock: {
      insertVideoEmbedBlock: (attrs: {
        src: string;
        title?: string;
        poster?: string;
        width?: VideoWidthOption;
        aspectRatio?: VideoAspectRatioOption;
      }) => ReturnType;
    };
    quizCheckBlock: {
      insertQuizCheckBlock: (attrs?: {
        question?: string;
        optionsJson?: string;
        correctIndex?: number;
        explanation?: string;
      }) => ReturnType;
    };
  }
}

function focusOrCreateParagraphAfterNode(props: Pick<NodeViewProps, 'editor' | 'getPos' | 'node'>) {
  const { editor, getPos, node } = props;
  if (typeof getPos !== 'function') return;
  const pos = getPos();
  if (typeof pos !== 'number') return;
  const afterPos = pos + node.nodeSize;
  const nextNode = editor.state.doc.nodeAt(afterPos);
  if (nextNode && nextNode.type.name === 'paragraph') {
    editor.chain().focus(afterPos + 1).run();
  } else {
    editor.chain().focus().insertContentAt(afterPos, { type: 'paragraph' }).setTextSelection(afterPos + 1).run();
  }
}

// 1. Typography Weight + Paragraph Spacing Extension
export const TypographySpacingExtension = Extension.create({
  name: 'typographySpacing',

  addGlobalAttributes() {
    return [
      {
        types: ['textStyle'],
        attributes: {
          fontWeight: {
            default: null,
            parseHTML: (el) => el.style.fontWeight || null,
            renderHTML: (attrs) => (attrs.fontWeight ? { style: `font-weight: ${attrs.fontWeight}` } : {}),
          },
        },
      },
      {
        types: ['paragraph', 'heading'],
        attributes: {
          paragraphSpacing: {
            default: null,
            parseHTML: (el) => el.style.marginBottom || null,
            renderHTML: (attrs) => (attrs.paragraphSpacing ? { style: `margin-bottom: ${attrs.paragraphSpacing}` } : {}),
          },
        },
      },
    ];
  },

  addCommands() {
    return {
      setFontWeight:
        (weight) =>
        ({ chain }) =>
          weight
            ? chain().setMark('textStyle', { fontWeight: weight } as Record<string, unknown>).run()
            : chain().setMark('textStyle', { fontWeight: null } as Record<string, unknown>).removeEmptyTextStyle().run(),

      setParagraphSpacing:
        (spacing) =>
        ({ commands }) => {
          const okP = commands.updateAttributes('paragraph', { paragraphSpacing: spacing });
          const okH = commands.updateAttributes('heading', { paragraphSpacing: spacing });
          return okP || okH;
        },
    };
  },
});

// 2. Enhanced Code Block with Language + Terminal Toggle + Copy + Tab indentation
const CodeBlockNodeView = ({ node, updateAttributes, editor }: NodeViewProps) => {
  const [copied, setCopied] = useState(false);
  const language = (node.attrs.language as string) || 'bash';
  const terminal = Boolean(node.attrs.terminal);
  const filename = (node.attrs.filename as string) || '';

  const copyText = () => {
    navigator.clipboard.writeText(node.textContent || '');
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <NodeViewWrapper
      className={cn(
        'my-4 rounded-xl border overflow-hidden',
        terminal ? 'bg-[#02050b] border-cyber-cyan/30' : 'bg-[#030816] border-white/15'
      )}
    >
      <div
        contentEditable={false}
        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-white/[0.04] border-b border-white/10 text-[11px]"
      >
        <div className="flex items-center gap-2">
          {terminal && (
            <div className="flex items-center gap-1 mr-1">
              <span className="w-2 h-2 rounded-full bg-red-400/80" />
              <span className="w-2 h-2 rounded-full bg-amber-400/80" />
              <span className="w-2 h-2 rounded-full bg-emerald-400/80" />
            </div>
          )}
          <select
            disabled={!editor.isEditable}
            value={language}
            onChange={(e) => updateAttributes({ language: e.target.value })}
            className="bg-[#091122] border border-white/15 rounded-md px-2 py-1 text-[11px] font-mono text-cyber-cyan outline-none"
          >
            {CYBER_CODE_LANGUAGES.map((l) => (
              <option key={l.id} value={l.id} className="bg-[#060d1d]">
                {l.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => updateAttributes({ terminal: !terminal })}
            className={cn(
              'px-2 py-1 rounded-md border font-mono text-[10px] flex items-center gap-1 transition',
              terminal
                ? 'bg-cyber-cyan/15 border-cyber-cyan/40 text-cyber-cyan'
                : 'bg-white/5 border-white/10 text-gray-400 hover:text-white'
            )}
            title="Toggle Terminal Shell Look"
          >
            <Terminal className="w-3 h-3" /> Terminal
          </button>

          <input
            type="text"
            value={filename}
            onChange={(e) => updateAttributes({ filename: e.target.value })}
            placeholder="optional filename (e.g. scan.py)"
            className="hidden sm:inline-block bg-transparent border border-white/10 rounded-md px-2 py-1 text-[11px] font-mono text-gray-300 placeholder:text-gray-600 outline-none focus:border-cyber-cyan/50 w-44"
          />
        </div>

        <button
          type="button"
          onClick={copyText}
          className="px-2 py-1 rounded-md bg-white/5 hover:bg-white/10 text-gray-300 text-[10px] font-mono flex items-center gap-1"
        >
          {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <ClipboardCopy className="w-3 h-3" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>

      <pre className="!m-0 !border-0 !rounded-none !bg-transparent p-4 font-mono text-sm text-slate-200 overflow-x-auto">
        <NodeViewContent as="div" className={`language-${language} outline-none`} />
      </pre>
    </NodeViewWrapper>
  );
};

export const CodeBlockEnhanced = Node.create({
  name: 'codeBlock',
  content: 'text*',
  marks: '',
  group: 'block',
  code: true,
  defining: true,

  addAttributes() {
    return {
      language: {
        default: 'bash',
        parseHTML: (el) => {
          const dataLang = el.getAttribute('data-language');
          if (dataLang) return dataLang;
          const codeEl = el.querySelector('code');
          const cls = codeEl?.getAttribute('class') || '';
          const match = cls.match(/language-([a-z0-9_-]+)/i);
          return match ? match[1] : 'bash';
        },
      },
      terminal: {
        default: false,
        parseHTML: (el) => el.getAttribute('data-terminal') === 'true',
      },
      filename: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-filename') || '',
      },
    };
  },

  parseHTML() {
    return [{ tag: 'pre', preserveWhitespace: 'full' }];
  },

  renderHTML({ node }) {
    const language = (node.attrs.language as string) || 'bash';
    const terminal = node.attrs.terminal ? 'true' : 'false';
    const filename = (node.attrs.filename as string) || '';
    const preAttrs: Record<string, string> = {
      'data-language': language,
      'data-terminal': terminal,
    };
    if (filename) preAttrs['data-filename'] = filename;
    return ['pre', preAttrs, ['code', { class: `language-${language}` }, 0]];
  },

  addCommands() {
    return {
      setCodeBlockEnhanced:
        (attrs) =>
        ({ commands }) =>
          commands.setNode(this.name, attrs),
      toggleCodeBlockEnhanced:
        (attrs) =>
        ({ commands }) =>
          commands.toggleNode(this.name, 'paragraph', attrs),
    };
  },

  addKeyboardShortcuts() {
    return {
      Tab: () => {
        if (!this.editor.isActive('codeBlock')) return false;
        return this.editor.commands.insertContent('  ');
      },
      'Mod-Enter': () => {
        if (!this.editor.isActive('codeBlock')) return false;
        return this.editor.commands.exitCode();
      },
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(CodeBlockNodeView);
  },
});

// 3. Task Checklist Nodes (zero raw <input> so sanitizeHtmlBasic keeps it clean)
const TaskItemNodeView = ({ node, updateAttributes }: NodeViewProps) => {
  const checked = Boolean(node.attrs.checked);
  return (
    <NodeViewWrapper as="li" data-type="taskItem" data-checked={checked ? 'true' : 'false'} className="flex items-start gap-2.5 my-1.5 list-none">
      <button
        type="button"
        contentEditable={false}
        onClick={() => updateAttributes({ checked: !checked })}
        className={cn(
          'mt-1 shrink-0 rounded transition',
          checked ? 'text-cyber-cyan' : 'text-gray-500 hover:text-gray-300'
        )}
        title={checked ? 'Mark incomplete' : 'Mark complete'}
      >
        {checked ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
      </button>
      <div className={cn('flex-1 min-w-0', checked && 'line-through text-gray-500')}>
        <NodeViewContent as="div" />
      </div>
    </NodeViewWrapper>
  );
};

export const TaskItem = Node.create({
  name: 'taskItem',
  content: 'paragraph block*',
  defining: true,

  addAttributes() {
    return {
      checked: {
        default: false,
        parseHTML: (el) => el.getAttribute('data-checked') === 'true',
        renderHTML: (attrs) => ({
          'data-type': 'taskItem',
          'data-checked': attrs.checked ? 'true' : 'false',
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'li[data-type="taskItem"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['li', mergeAttributes(HTMLAttributes, { 'data-type': 'taskItem' }), ['div', 0]];
  },

  addKeyboardShortcuts() {
    return {
      Enter: () => {
        if (!this.editor.isActive('taskItem')) return false;
        return this.editor.commands.splitListItem(this.name);
      },
      Tab: () => {
        if (!this.editor.isActive('taskItem')) return false;
        return this.editor.commands.sinkListItem(this.name);
      },
      'Shift-Tab': () => {
        if (!this.editor.isActive('taskItem')) return false;
        return this.editor.commands.liftListItem(this.name);
      },
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(TaskItemNodeView);
  },
});

export const TaskList = Node.create({
  name: 'taskList',
  group: 'block list',
  content: 'taskItem+',

  parseHTML() {
    return [{ tag: 'ul[data-type="taskList"]' }];
  },

  renderHTML() {
    return ['ul', { 'data-type': 'taskList' }, 0];
  },

  addCommands() {
    return {
      toggleTaskList:
        () =>
        ({ commands }) =>
          commands.toggleList(this.name, 'taskItem'),
    };
  },
});

// 4. Callout / Warning / Important / Steps / Exercise Block
const CALLOUT_STYLES: Record<CalloutVariant, { label: string; border: string; iconColor: string; Icon: React.ComponentType<{ className?: string }> }> = {
  info: { label: 'Callout Note', border: 'border-cyber-cyan/40 bg-cyber-cyan/5', iconColor: 'text-cyber-cyan', Icon: Info },
  warning: { label: 'Security Warning', border: 'border-amber-500/40 bg-amber-500/5', iconColor: 'text-amber-400', Icon: AlertTriangle },
  important: { label: 'Critical Rule', border: 'border-red-500/40 bg-red-500/5', iconColor: 'text-red-400', Icon: ShieldAlert },
  tip: { label: 'Key Concept', border: 'border-emerald-500/40 bg-emerald-500/5', iconColor: 'text-emerald-400', Icon: Lightbulb },
  steps: { label: 'Step-by-Step Guide', border: 'border-sky-500/40 bg-sky-500/5', iconColor: 'text-sky-400', Icon: ListChecks },
  exercise: { label: 'Practical Lab Exercise', border: 'border-cyber-pink/40 bg-cyber-pink/5', iconColor: 'text-cyber-pink', Icon: Dumbbell },
};

const CalloutNodeView = ({ node, updateAttributes, deleteNode }: NodeViewProps) => {
  const variant = ((node.attrs.variant as CalloutVariant) in CALLOUT_STYLES
    ? node.attrs.variant
    : 'info') as CalloutVariant;
  const title = (node.attrs.title as string) || CALLOUT_STYLES[variant].label;
  const meta = CALLOUT_STYLES[variant];
  const IconComp = meta.Icon;

  return (
    <NodeViewWrapper data-callout={variant} className={cn('my-4 rounded-xl border p-4', meta.border)}>
      <div contentEditable={false} className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2 flex-1 min-w-[200px]">
          <IconComp className={cn('w-4 h-4 shrink-0', meta.iconColor)} />
          <input
            type="text"
            value={title}
            onChange={(e) => updateAttributes({ title: e.target.value })}
            placeholder="Callout Heading"
            className="bg-transparent text-xs font-bold uppercase tracking-wider text-white outline-none w-full border-b border-transparent focus:border-white/25 pb-0.5"
          />
        </div>
        <div className="flex items-center gap-1.5">
          <select
            value={variant}
            onChange={(e) => updateAttributes({ variant: e.target.value })}
            className="bg-[#091122] border border-white/10 rounded px-2 py-0.5 text-[10px] font-mono text-gray-300 outline-none"
          >
            {Object.entries(CALLOUT_STYLES).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
          <button type="button" onClick={deleteNode} className="p-1 text-gray-500 hover:text-red-400" title="Remove block">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
      <div className="text-sm text-slate-200">
        <NodeViewContent />
      </div>
    </NodeViewWrapper>
  );
};

export const CalloutBlock = Node.create({
  name: 'calloutBlock',
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      variant: {
        default: 'info',
        parseHTML: (el) => el.getAttribute('data-callout') || 'info',
      },
      title: {
        default: 'Callout Note',
        parseHTML: (el) => el.getAttribute('data-title') || 'Callout Note',
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-callout]' }];
  },

  renderHTML({ node }) {
    return [
      'div',
      {
        'data-callout': node.attrs.variant || 'info',
        'data-title': node.attrs.title || 'Callout Note',
      },
      0,
    ];
  },

  addCommands() {
    return {
      insertCalloutBlock:
        (attrs) =>
        ({ commands }) => {
          const variant = attrs?.variant || 'info';
          const title = attrs?.title || CALLOUT_STYLES[variant].label;
          const defaultBody =
            variant === 'steps'
              ? '<ol><li>Inspect system state or configuration</li><li>Apply security control</li><li>Verify enforcement</li></ol>'
              : variant === 'exercise'
              ? '<p><strong>Objective:</strong> Reproduce and remediate the target scenario in an isolated lab.</p><ul><li>Deliverable 1: Observation summary</li><li>Deliverable 2: Mitigation snippet</li></ul>'
              : '<p>Enter key security guidance or context here...</p>';
          return commands.insertContent(
            `<div data-callout="${variant}" data-title="${title}">${defaultBody}</div>`
          );
        },
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(CalloutNodeView);
  },
});

// 5. Collapsible Section (<details><summary>...)
const CollapsibleNodeView = ({ node, updateAttributes, deleteNode }: NodeViewProps) => {
  const [expanded, setExpanded] = useState(true);
  const title = (node.attrs.title as string) || 'Expandable Section';

  return (
    <NodeViewWrapper className="my-4 rounded-xl border border-white/15 bg-white/[0.02] overflow-hidden">
      <div contentEditable={false} className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-white/[0.04] border-b border-white/10">
        <div className="flex items-center gap-2 flex-1">
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            className="text-cyber-cyan hover:text-white"
            title={expanded ? 'Collapse preview' : 'Expand preview'}
          >
            {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>
          <input
            type="text"
            value={title}
            onChange={(e) => updateAttributes({ title: e.target.value })}
            placeholder="Collapsible section heading..."
            className="bg-transparent text-xs font-bold text-white outline-none w-full"
          />
        </div>
        <button type="button" onClick={deleteNode} className="p-1 text-gray-500 hover:text-red-400" title="Remove collapsible block">
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
      {expanded && (
        <div className="p-4 text-sm text-slate-300">
          <NodeViewContent />
        </div>
      )}
    </NodeViewWrapper>
  );
};

export const CollapsibleSection = Node.create({
  name: 'collapsibleSection',
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      title: {
        default: 'Click to expand detailed explanation',
        parseHTML: (el) => {
          const sum = el.querySelector('summary');
          return el.getAttribute('data-title') || sum?.textContent || 'Click to expand detailed explanation';
        },
      },
      open: {
        default: false,
        parseHTML: (el) => el.hasAttribute('open'),
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'details',
        contentElement: 'div.collapsible-body',
      },
    ];
  },

  renderHTML({ node }) {
    const title = (node.attrs.title as string) || 'Click to expand';
    const attrs: Record<string, string> = { 'data-title': title };
    if (node.attrs.open) attrs.open = 'true';
    return ['details', attrs, ['summary', {}, title], ['div', { class: 'collapsible-body' }, 0]];
  },

  addCommands() {
    return {
      insertCollapsibleSection:
        (attrs) =>
        ({ commands }) => {
          const title = attrs?.title || 'Show Detailed Solution / Deep Dive';
          return commands.insertContent(
            `<details data-title="${title}"><summary>${title}</summary><div class="collapsible-body"><p>Add deep-dive notes, answers, or lab hints here...</p></div></details>`
          );
        },
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(CollapsibleNodeView);
  },
});

// 6. Inline Block Image with easy selection, removal, and write-below helper
const InlineImageNodeView = ({ node, selected, updateAttributes, deleteNode, editor, getPos }: NodeViewProps) => {
  const src = (node.attrs.src as string) || '';
  const alt = (node.attrs.alt as string) || '';

  return (
    <NodeViewWrapper
      className={cn(
        'my-4 relative group rounded-xl transition',
        selected && 'ring-2 ring-cyber-cyan/70 ring-offset-2 ring-offset-[#0a1326]'
      )}
    >
      <div contentEditable={false} className="relative inline-block max-w-full">
        {isSafeHttpUrl(src) ? (
          <img
            src={src}
            alt={alt || 'Lesson illustration'}
            className="max-w-full max-h-[520px] h-auto object-contain rounded-xl border border-white/10 bg-black/30 !my-0"
          />
        ) : (
          <div className="p-4 rounded-xl border border-red-500/30 bg-red-500/10 text-xs text-red-300">
            Blocked invalid or unsafe image URL.
          </div>
        )}
        <div
          className={cn(
            'absolute top-2 right-2 flex items-center gap-1.5 transition',
            selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
          )}
        >
          <button
            type="button"
            onClick={() => focusOrCreateParagraphAfterNode({ editor, getPos, node })}
            className="px-2 py-1 rounded-lg bg-black/80 border border-white/15 text-[11px] font-medium text-cyber-cyan hover:bg-black flex items-center gap-1 shadow-lg"
            title="Continue writing below image"
          >
            <CornerDownLeft className="w-3 h-3" /> Write below
          </button>
          <button
            type="button"
            onClick={deleteNode}
            className="p-1.5 rounded-lg bg-black/80 border border-white/15 text-gray-300 hover:text-red-400 shadow-lg"
            title="Remove image"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
        {selected && (
          <div className="mt-2">
            <input
              type="text"
              value={alt}
              onChange={(e) => updateAttributes({ alt: e.target.value })}
              placeholder="Accessible image alt text..."
              className="w-full max-w-md bg-black/50 border border-white/10 rounded-lg px-2.5 py-1 text-xs text-gray-300 outline-none focus:border-cyber-cyan/50"
            />
          </div>
        )}
      </div>
    </NodeViewWrapper>
  );
};

export const InlineBlockImage = ImageExtension.extend({
  inline: false,
  group: 'block',
  selectable: true,
  draggable: true,

  addNodeView() {
    return ReactNodeViewRenderer(InlineImageNodeView);
  },
});

// 6b. Figure with Image + Editable Caption
const FigureNodeView = ({ node, updateAttributes, deleteNode, editor, getPos }: NodeViewProps) => {
  const src = (node.attrs.src as string) || '';
  const alt = (node.attrs.alt as string) || '';
  const caption = (node.attrs.caption as string) || '';

  return (
    <NodeViewWrapper className="my-5 rounded-xl border border-white/10 bg-[#050a16] p-3">
      <div contentEditable={false} className="space-y-2.5">
        <div className="relative group">
          {isSafeHttpUrl(src) ? (
            <img src={src} alt={alt || caption || 'Illustration'} className="w-full max-h-[420px] object-contain rounded-lg bg-black/40 !my-0" />
          ) : (
            <div className="p-6 text-center text-xs text-red-400">Invalid image URL</div>
          )}
          <div className="absolute top-2 right-2 flex items-center gap-1.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition">
            <button
              type="button"
              onClick={() => focusOrCreateParagraphAfterNode({ editor, getPos, node })}
              className="px-2 py-1 rounded-lg bg-black/80 border border-white/15 text-[11px] font-medium text-cyber-cyan hover:bg-black flex items-center gap-1"
              title="Continue writing below figure"
            >
              <CornerDownLeft className="w-3 h-3" /> Write below
            </button>
            <button
              type="button"
              onClick={deleteNode}
              className="p-1.5 rounded-lg bg-black/80 border border-white/15 text-gray-300 hover:text-red-400"
              title="Remove figure"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            type="text"
            value={caption}
            onChange={(e) => updateAttributes({ caption: e.target.value })}
            placeholder="Image caption (shown under image)..."
            className="bg-black/40 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-gray-200 outline-none focus:border-cyber-cyan/50"
          />
          <input
            type="text"
            value={alt}
            onChange={(e) => updateAttributes({ alt: e.target.value })}
            placeholder="Accessible alt text..."
            className="bg-black/40 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-gray-400 outline-none focus:border-cyber-cyan/50"
          />
        </div>
      </div>
    </NodeViewWrapper>
  );
};

export const FigureBlock = Node.create({
  name: 'figureBlock',
  group: 'block',
  atom: true,

  addAttributes() {
    return {
      src: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-src') || el.querySelector('img')?.getAttribute('src') || '',
      },
      alt: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-alt') || el.querySelector('img')?.getAttribute('alt') || '',
      },
      caption: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-caption') || el.querySelector('figcaption')?.textContent || '',
      },
    };
  },

  parseHTML() {
    return [{ tag: 'figure' }];
  },

  renderHTML({ node }) {
    const src = (node.attrs.src as string) || '';
    const alt = (node.attrs.alt as string) || '';
    const caption = (node.attrs.caption as string) || '';
    return [
      'figure',
      { 'data-src': src, 'data-alt': alt, 'data-caption': caption },
      ['img', { src, alt }],
      ...(caption ? [['figcaption', {}, caption]] : []),
    ];
  },

  addCommands() {
    return {
      insertFigureBlock:
        (attrs) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs }),
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(FigureNodeView);
  },
});

// 7. Declarative Safe Video Embed Block (no raw <iframe> saved into HTML)
const VIDEO_WIDTH_CLASS: Record<VideoWidthOption, string> = {
  '100%': 'w-full',
  '75%': 'w-full md:w-3/4 mx-auto',
  '50%': 'w-full md:w-1/2 mx-auto',
};

const VIDEO_ASPECT_CLASS: Record<VideoAspectRatioOption, string> = {
  '16/9': 'aspect-video',
  '4/3': 'aspect-[4/3]',
  '1/1': 'aspect-square',
  auto: '',
};

const VideoEmbedNodeView = ({ node, updateAttributes, deleteNode, editor, getPos }: NodeViewProps) => {
  const src = (node.attrs.src as string) || '';
  const title = (node.attrs.title as string) || 'Video Tutorial';
  const poster = (node.attrs.poster as string) || '';
  const width = normalizeVideoWidth(node.attrs.width);
  const aspectRatio = normalizeVideoAspectRatio(node.attrs.aspectRatio);
  const embed = getTrustedVideoEmbedUrl(src);
  const safePoster = poster && isSafeHttpUrl(poster) ? poster : '';

  return (
    <NodeViewWrapper contentEditable={false} className="my-5 rounded-xl border border-white/15 bg-[#050a16] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-cyber-cyan">
          <Film className="w-4 h-4" /> Embedded Video
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => focusOrCreateParagraphAfterNode({ editor, getPos, node })}
            className="px-2 py-1 rounded-lg bg-white/5 border border-white/10 text-[11px] font-medium text-cyber-cyan hover:bg-white/10 flex items-center gap-1"
            title="Continue writing below video"
          >
            <CornerDownLeft className="w-3 h-3" /> Write below
          </button>
          <button
            type="button"
            onClick={deleteNode}
            className="p-1 text-gray-500 hover:text-red-400"
            title="Remove video"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <input
          type="text"
          value={title}
          onChange={(e) => updateAttributes({ title: e.target.value })}
          placeholder="Video title"
          className="bg-black/40 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-cyber-cyan/50"
        />
        <input
          type="text"
          value={src}
          onChange={(e) => updateAttributes({ src: e.target.value })}
          placeholder="YouTube, Vimeo, or /uploads/videos/... URL"
          className="bg-black/40 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs font-mono text-gray-300 outline-none focus:border-cyber-cyan/50"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
        <input
          type="text"
          value={poster}
          onChange={(e) => updateAttributes({ poster: e.target.value })}
          placeholder="Optional poster image URL (/uploads/...)"
          className="sm:col-span-2 bg-black/40 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs font-mono text-gray-300 outline-none focus:border-cyber-cyan/50"
        />
        <select
          aria-label="Video Width"
          value={width}
          onChange={(e) => updateAttributes({ width: normalizeVideoWidth(e.target.value) })}
          className="bg-black/40 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-gray-300 outline-none"
        >
          <option value="100%">Width: 100%</option>
          <option value="75%">Width: 75%</option>
          <option value="50%">Width: 50%</option>
        </select>
        <select
          aria-label="Aspect Ratio"
          value={aspectRatio}
          onChange={(e) => updateAttributes({ aspectRatio: normalizeVideoAspectRatio(e.target.value) })}
          className="bg-black/40 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-gray-300 outline-none"
        >
          <option value="16/9">Ratio: 16:9</option>
          <option value="4/3">Ratio: 4:3</option>
          <option value="1/1">Ratio: 1:1</option>
          <option value="auto">Ratio: Auto</option>
        </select>
      </div>

      <div className={VIDEO_WIDTH_CLASS[width]}>
        {embed.type === 'iframe' && (
          <div className={cn(VIDEO_ASPECT_CLASS[aspectRatio] || 'aspect-video', 'rounded-lg overflow-hidden border border-white/10 bg-black')}>
            <iframe
              src={embed.src}
              title={title}
              loading="lazy"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="w-full h-full"
            />
          </div>
        )}
        {embed.type === 'video' && (
          <div className={cn(VIDEO_ASPECT_CLASS[aspectRatio], 'rounded-lg overflow-hidden border border-white/10 bg-black')}>
            <video
              src={embed.src}
              poster={safePoster || undefined}
              controls
              playsInline
              preload="metadata"
              className={aspectRatio === 'auto' ? 'w-full max-h-96 bg-black' : 'w-full h-full object-contain bg-black'}
            />
          </div>
        )}
        {embed.type === 'external' && (
          <div className="p-3.5 rounded-lg border border-amber-500/30 bg-amber-500/5 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-2">
            <span>This external URL cannot be embedded directly inside a video player; public visitors will see a safe link card.</span>
            <a
              href={embed.src}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-cyber-cyan hover:underline"
            >
              Open URL <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}
        {embed.type === 'unsupported' && (
          <div className="p-4 rounded-lg border border-red-500/20 bg-red-500/5 text-xs text-red-300">
            Invalid or unsafe video URL. Provide a YouTube, Vimeo, or direct MP4/WebM/MOV/OGG/uploaded video URL.
          </div>
        )}
      </div>
    </NodeViewWrapper>
  );
};

export const VideoEmbedBlock = Node.create({
  name: 'videoEmbedBlock',
  group: 'block',
  atom: true,

  addAttributes() {
    return {
      src: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-src') || '',
      },
      title: {
        default: 'Video Demonstration',
        parseHTML: (el) => el.getAttribute('data-title') || 'Video Demonstration',
      },
      poster: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-poster') || '',
      },
      width: {
        default: '100%',
        parseHTML: (el) => normalizeVideoWidth(el.getAttribute('data-width')),
      },
      aspectRatio: {
        default: '16/9',
        parseHTML: (el) => normalizeVideoAspectRatio(el.getAttribute('data-aspect-ratio')),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-block="video-embed"]' }];
  },

  renderHTML({ node }) {
    const rawPoster = typeof node.attrs.poster === 'string' ? node.attrs.poster.trim() : '';
    const safePoster = rawPoster && isSafeHttpUrl(rawPoster) ? rawPoster : '';
    const attrs: Record<string, string> = {
      'data-block': 'video-embed',
      'data-src': (node.attrs.src as string) || '',
      'data-title': (node.attrs.title as string) || 'Video Demonstration',
      'data-width': normalizeVideoWidth(node.attrs.width),
      'data-aspect-ratio': normalizeVideoAspectRatio(node.attrs.aspectRatio),
    };
    if (safePoster) {
      attrs['data-poster'] = safePoster;
    }
    return ['div', attrs, (node.attrs.title as string) || 'Embedded Video'];
  },

  addCommands() {
    return {
      insertVideoEmbedBlock:
        (attrs) =>
        ({ commands }) =>
          commands.insertContent({
            type: this.name,
            attrs: {
              ...attrs,
              width: normalizeVideoWidth(attrs.width),
              aspectRatio: normalizeVideoAspectRatio(attrs.aspectRatio),
              poster: attrs.poster && isSafeHttpUrl(attrs.poster) ? attrs.poster : '',
            },
          }),
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(VideoEmbedNodeView);
  },
});

// 8. Interactive Knowledge Check Quiz Block
function safeParseOptions(jsonStr: unknown): string[] {
  if (typeof jsonStr !== 'string') return ['Option A', 'Option B', 'Option C'];
  try {
    const parsed = JSON.parse(jsonStr);
    if (Array.isArray(parsed) && parsed.length >= 2) return parsed.map(String);
  } catch {
    // ignore
  }
  return ['Option A', 'Option B', 'Option C'];
}

const QuizCheckNodeView = ({ node, updateAttributes, deleteNode }: NodeViewProps) => {
  const question = (node.attrs.question as string) || 'Quick Knowledge Check';
  const options = safeParseOptions(node.attrs.optionsJson);
  const correctIndex = Number(node.attrs.correctIndex) || 0;
  const explanation = (node.attrs.explanation as string) || '';

  const updateOption = (idx: number, val: string) => {
    const next = [...options];
    next[idx] = val;
    updateAttributes({ optionsJson: JSON.stringify(next) });
  };

  const addOption = () => {
    if (options.length >= 6) return;
    updateAttributes({ optionsJson: JSON.stringify([...options, `Option ${String.fromCharCode(65 + options.length)}`]) });
  };

  const removeOption = (idx: number) => {
    if (options.length <= 2) return;
    const next = options.filter((_, i) => i !== idx);
    const nextCorrect = correctIndex >= next.length ? 0 : correctIndex;
    updateAttributes({ optionsJson: JSON.stringify(next), correctIndex: nextCorrect });
  };

  return (
    <NodeViewWrapper contentEditable={false} className="my-5 rounded-xl border border-cyber-cyan/30 bg-[#071124] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyber-cyan">
          <HelpCircle className="w-4 h-4" /> Interactive Knowledge Check
        </div>
        <button type="button" onClick={deleteNode} className="p-1 text-gray-500 hover:text-red-400">
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      <input
        type="text"
        value={question}
        onChange={(e) => updateAttributes({ question: e.target.value })}
        placeholder="Enter review question..."
        className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-xs font-semibold text-white outline-none focus:border-cyber-cyan"
      />

      <div className="space-y-1.5">
        {options.map((opt, idx) => (
          <div key={idx} className="flex items-center gap-2">
            <input
              type="radio"
              checked={correctIndex === idx}
              onChange={() => updateAttributes({ correctIndex: idx })}
              title="Mark as correct answer"
              className="accent-[#00f2ff]"
            />
            <input
              type="text"
              value={opt}
              onChange={(e) => updateOption(idx, e.target.value)}
              className="flex-1 bg-black/40 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-gray-200 outline-none"
            />
            {options.length > 2 && (
              <button type="button" onClick={() => removeOption(idx)} className="text-gray-500 hover:text-red-400 p-1">
                <Trash2 className="w-3 h-3" />
              </button>
            )}
          </div>
        ))}
        {options.length < 6 && (
          <button type="button" onClick={addOption} className="text-[11px] font-semibold text-cyber-cyan hover:underline flex items-center gap-1 mt-1">
            <Plus className="w-3 h-3" /> Add Option
          </button>
        )}
      </div>

      <input
        type="text"
        value={explanation}
        onChange={(e) => updateAttributes({ explanation: e.target.value })}
        placeholder="Explanation shown after student checks answer..."
        className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-1.5 text-xs text-gray-300 outline-none"
      />
    </NodeViewWrapper>
  );
};

export const QuizCheckBlock = Node.create({
  name: 'quizCheckBlock',
  group: 'block',
  atom: true,

  addAttributes() {
    return {
      question: {
        default: 'Which protocol encrypts web traffic in transit?',
        parseHTML: (el) => el.getAttribute('data-question') || 'Knowledge Check',
      },
      optionsJson: {
        default: JSON.stringify(['HTTP', 'TLS / HTTPS', 'Telnet', 'FTP']),
        parseHTML: (el) => el.getAttribute('data-options') || '["Option A","Option B"]',
      },
      correctIndex: {
        default: 1,
        parseHTML: (el) => Number(el.getAttribute('data-correct') || 0),
      },
      explanation: {
        default: 'TLS provides confidentiality and integrity over transport channels.',
        parseHTML: (el) => el.getAttribute('data-explanation') || '',
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-block="quiz-check"]' }];
  },

  renderHTML({ node }) {
    return [
      'div',
      {
        'data-block': 'quiz-check',
        'data-question': node.attrs.question || '',
        'data-options': node.attrs.optionsJson || '[]',
        'data-correct': String(node.attrs.correctIndex ?? 0),
        'data-explanation': node.attrs.explanation || '',
      },
      node.attrs.question || 'Knowledge Check',
    ];
  },

  addCommands() {
    return {
      insertQuizCheckBlock:
        (attrs) =>
        ({ commands }) =>
          commands.insertContent({
            type: this.name,
            attrs: {
              question: attrs?.question || 'Which security control prevents SQL injection queries?',
              optionsJson:
                attrs?.optionsJson ||
                JSON.stringify(['Client-side alerts', 'Parameterized prepared statements', 'Disabling TLS', 'Obfuscated URLs']),
              correctIndex: attrs?.correctIndex ?? 1,
              explanation:
                attrs?.explanation ||
                'Parameterized queries separate SQL instructions from untrusted user-supplied parameters.',
            },
          }),
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(QuizCheckNodeView);
  },
});
