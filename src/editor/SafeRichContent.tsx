import React, { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import Prism from 'prismjs';
import 'prismjs/themes/prism-tomorrow.css';
import 'prismjs/components/prism-markup';
import 'prismjs/components/prism-css';
import 'prismjs/components/prism-clike';
import 'prismjs/components/prism-javascript';
import 'prismjs/components/prism-typescript';
import 'prismjs/components/prism-bash';
import 'prismjs/components/prism-python';
import 'prismjs/components/prism-powershell';
import 'prismjs/components/prism-sql';
import 'prismjs/components/prism-json';
import 'prismjs/components/prism-yaml';
import 'prismjs/components/prism-c';
import 'prismjs/components/prism-cpp';
import 'prismjs/components/prism-java';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronRight,
  Copy,
  Dumbbell,
  ExternalLink,
  Film,
  HelpCircle,
  Info,
  Lightbulb,
  ListChecks,
  ShieldAlert,
  Square,
  Terminal,
  XCircle,
} from 'lucide-react';
import {
  VideoAspectRatioOption,
  VideoWidthOption,
  getTrustedVideoEmbedUrl,
  normalizeVideoAspectRatio,
  normalizeVideoWidth,
  slugify,
} from '../types/lms';
import { cn } from '../lib/utils';

const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'hr',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'del',
  'mark',
  'code',
  'pre',
  'blockquote',
  'ul',
  'ol',
  'li',
  'a',
  'img',
  'figure',
  'figcaption',
  'details',
  'summary',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'span',
  'div',
]);

export interface HeadingOutlineItem {
  id: string;
  level: number;
  text: string;
}

export function extractHeadingsFromHtml(html?: string): HeadingOutlineItem[] {
  if (!html) return [];
  const matches = Array.from(html.matchAll(/<h([1-4])[^>]*>([\s\S]*?)<\/h\1>/gi));
  const seen = new Map<string, number>();
  const out: HeadingOutlineItem[] = [];
  for (const m of matches) {
    const level = Number(m[1]);
    const text = m[2].replace(/<[^>]+>/g, '').replace(/&nbsp;/gi, ' ').trim();
    if (!text) continue;
    const base = `sec-${slugify(text)}`;
    const count = seen.get(base) || 0;
    seen.set(base, count + 1);
    const id = count === 0 ? base : `${base}-${count}`;
    out.push({ id, level, text });
  }
  return out;
}

function isSafeUrl(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('/uploads/') && !url.includes('..')) return true;
  try {
    const parsed = new URL(url, window.location.origin);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function parseSafeInlineStyle(styleStr: string | null): React.CSSProperties | undefined {
  if (!styleStr) return undefined;
  const style: React.CSSProperties = {};
  const declarations = styleStr.split(';');
  for (const decl of declarations) {
    const idx = decl.indexOf(':');
    if (idx <= 0) continue;
    const prop = decl.slice(0, idx).trim().toLowerCase();
    const val = decl.slice(idx + 1).trim();
    if (!val || /url\s*\(|expression|javascript:|vbscript:/i.test(val)) continue;

    if (prop === 'color' && /^(#[0-9a-fA-F]{3,8}|rgba?\([\d\s,.]+\)|[a-zA-Z]{2,24})$/.test(val)) {
      style.color = val;
    } else if (prop === 'background-color' && /^(#[0-9a-fA-F]{3,8}|rgba?\([\d\s,.]+\)|[a-zA-Z]{2,24})$/.test(val)) {
      style.backgroundColor = val;
    } else if (prop === 'text-align' && ['left', 'center', 'right', 'justify'].includes(val)) {
      style.textAlign = val as React.CSSProperties['textAlign'];
    } else if (prop === 'font-family' && /^[a-zA-Z0-9\s,'"-]{1,100}$/.test(val)) {
      style.fontFamily = val;
    } else if (prop === 'font-size' && /^\d{1,3}(\.\d+)?(px|rem|em)$/.test(val)) {
      style.fontSize = val;
    } else if (prop === 'font-weight' && /^(normal|bold|[1-9]00)$/.test(val)) {
      style.fontWeight = val as React.CSSProperties['fontWeight'];
    } else if (prop === 'line-height' && /^(\d(\.\d{1,2})?|\d{1,3}px)$/.test(val)) {
      style.lineHeight = val;
    } else if (prop === 'margin-bottom' && /^\d{1,3}(\.\d+)?(px|rem|em)$/.test(val)) {
      style.marginBottom = val;
    }
  }
  return Object.keys(style).length > 0 ? style : undefined;
}

type PrismStream = string | Prism.Token | Array<string | Prism.Token>;

function renderPrismTokens(stream: PrismStream, prefix: string): React.ReactNode {
  if (typeof stream === 'string') return stream;
  if (Array.isArray(stream)) {
    return stream.map((item, idx) => renderPrismTokens(item, `${prefix}-${idx}`));
  }
  const alias = Array.isArray(stream.alias) ? stream.alias.join(' ') : stream.alias || '';
  const cls = `token ${stream.type}${alias ? ` ${alias}` : ''}`;
  return (
    <span key={prefix} className={cls}>
      {renderPrismTokens(stream.content as PrismStream, `${prefix}-c`)}
    </span>
  );
}

const CodeBlockViewer = ({
  code,
  language,
  terminal,
  filename,
}: {
  code: string;
  language: string;
  terminal: boolean;
  filename?: string;
}) => {
  const [copied, setCopied] = useState(false);
  const normalizedLang = language === 'html' ? 'markup' : language === 'sh' ? 'bash' : language || 'plaintext';
  const grammar = Prism.languages[normalizedLang];

  const tokens = useMemo(() => {
    if (!grammar) return code;
    return Prism.tokenize(code, grammar);
  }, [code, grammar]);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className={cn(
        'my-6 rounded-xl border overflow-hidden not-prose',
        terminal ? 'bg-[#02050b] border-cyber-cyan/30' : 'bg-[#070e1d] border-white/10'
      )}
    >
      <div className="flex items-center justify-between px-4 py-2 bg-white/[0.04] border-b border-white/10 text-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          {terminal && (
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-400/80" />
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80" />
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/80" />
            </div>
          )}
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-cyber-cyan">
            {terminal && <Terminal className="w-3.5 h-3.5" />}
            {filename || normalizedLang}
          </span>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="px-2.5 py-1 rounded-md bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-mono text-gray-200 flex items-center gap-1.5 transition"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'Copied' : 'Copy Code'}
        </button>
      </div>
      <pre className="!m-0 !bg-transparent p-4 overflow-x-auto text-sm font-mono leading-relaxed text-slate-200">
        <code className={`language-${normalizedLang}`}>{renderPrismTokens(tokens, 'tk')}</code>
      </pre>
    </div>
  );
};

const InteractiveQuizCheckCard = ({
  question,
  options,
  correctIndex,
  explanation,
}: {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}) => {
  const [selected, setSelected] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);

  const isCorrect = checked && selected === correctIndex;

  return (
    <div className="my-6 rounded-xl border border-cyber-cyan/30 bg-[#071124] p-5 not-prose space-y-4">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyber-cyan">
        <HelpCircle className="w-4 h-4" /> Knowledge Check
      </div>
      <h4 className="text-base font-bold text-white leading-snug">{question}</h4>
      <div className="space-y-2">
        {options.map((opt, idx) => {
          const active = selected === idx;
          const correctReveal = checked && idx === correctIndex;
          const wrongReveal = checked && active && idx !== correctIndex;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setSelected(idx);
                setChecked(false);
              }}
              className={cn(
                'w-full text-left px-3.5 py-2.5 rounded-lg border text-sm transition flex items-center justify-between gap-3',
                correctReveal
                  ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-200'
                  : wrongReveal
                  ? 'border-red-500/60 bg-red-500/10 text-red-200'
                  : active
                  ? 'border-cyber-cyan bg-cyber-cyan/10 text-white'
                  : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25'
              )}
            >
              <span>{opt}</span>
              {correctReveal && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
              {wrongReveal && <XCircle className="w-4 h-4 text-red-400 shrink-0" />}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          disabled={selected === null}
          onClick={() => setChecked(true)}
          className="px-4 py-2 rounded-lg bg-cyber-cyan text-cyber-bg text-xs font-bold disabled:opacity-40"
        >
          Check Answer
        </button>
        {checked && (
          <div className={cn('text-xs font-semibold', isCorrect ? 'text-emerald-400' : 'text-amber-300')}>
            {isCorrect ? 'Correct answer.' : `Review: Option ${correctIndex + 1} is correct.`}
          </div>
        )}
      </div>

      {checked && explanation && (
        <div className="p-3 rounded-lg bg-white/[0.04] border border-white/10 text-xs text-slate-300 leading-relaxed">
          {explanation}
        </div>
      )}
    </div>
  );
};

const CALLOUT_VIEW_META: Record<string, { border: string; titleColor: string; Icon: React.ComponentType<{ className?: string }> }> = {
  info: { border: 'border-cyber-cyan/40 bg-cyber-cyan/5', titleColor: 'text-cyber-cyan', Icon: Info },
  warning: { border: 'border-amber-500/40 bg-amber-500/5', titleColor: 'text-amber-400', Icon: AlertTriangle },
  important: { border: 'border-red-500/40 bg-red-500/5', titleColor: 'text-red-400', Icon: ShieldAlert },
  tip: { border: 'border-emerald-500/40 bg-emerald-500/5', titleColor: 'text-emerald-400', Icon: Lightbulb },
  steps: { border: 'border-sky-500/40 bg-sky-500/5', titleColor: 'text-sky-400', Icon: ListChecks },
  exercise: { border: 'border-cyber-pink/40 bg-cyber-pink/5', titleColor: 'text-cyber-pink', Icon: Dumbbell },
};

function renderDomNode(
  node: ChildNode,
  key: string,
  headingSeen: Map<string, number>
): React.ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const el = node as Element;
  const tag = el.tagName.toLowerCase();

  if (!ALLOWED_TAGS.has(tag)) {
    return Array.from(el.childNodes).map((child, idx) => renderDomNode(child, `${key}-${idx}`, headingSeen));
  }

  // Video embed declarative block
  if (tag === 'div' && el.getAttribute('data-block') === 'video-embed') {
    const src = el.getAttribute('data-src') || '';
    const title = el.getAttribute('data-title') || 'Video Tutorial';
    const rawPoster = el.getAttribute('data-poster') || '';
    const width = normalizeVideoWidth(el.getAttribute('data-width'));
    const aspectRatio = normalizeVideoAspectRatio(el.getAttribute('data-aspect-ratio'));
    const embed = getTrustedVideoEmbedUrl(src);
    if (embed.type === 'unsupported') return null;

    const safePoster = rawPoster && isSafeUrl(rawPoster) ? rawPoster : '';
    const widthClasses: Record<VideoWidthOption, string> = {
      '100%': 'w-full',
      '75%': 'w-full md:w-3/4 mx-auto',
      '50%': 'w-full md:w-1/2 mx-auto',
    };
    const aspectClasses: Record<VideoAspectRatioOption, string> = {
      '16/9': 'aspect-video',
      '4/3': 'aspect-[4/3]',
      '1/1': 'aspect-square',
      auto: '',
    };

    return (
      <div key={key} className={cn('my-6 not-prose', widthClasses[width])}>
        <div className="rounded-xl border border-white/10 bg-[#050a16] overflow-hidden">
          <div className="px-4 py-2 border-b border-white/10 text-xs font-semibold text-gray-200 flex items-center gap-2">
            <Film className="w-3.5 h-3.5 text-cyber-cyan shrink-0" />
            <span className="truncate">{title}</span>
          </div>
          {embed.type === 'iframe' ? (
            <div className={cn(aspectClasses[aspectRatio] || 'aspect-video', 'bg-black')}>
              <iframe
                src={embed.src}
                title={title}
                loading="lazy"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="w-full h-full"
              />
            </div>
          ) : embed.type === 'video' ? (
            <div className={cn(aspectClasses[aspectRatio], 'bg-black')}>
              <video
                src={embed.src}
                poster={safePoster || undefined}
                controls
                playsInline
                preload="metadata"
                className={aspectRatio === 'auto' ? 'w-full max-h-[520px] bg-black' : 'w-full h-full object-contain bg-black'}
              />
            </div>
          ) : (
            <div className="p-4 flex flex-wrap items-center justify-between gap-3 bg-black/40">
              <span className="text-xs text-slate-300">External video resource</span>
              <a
                href={embed.src}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyber-cyan/10 border border-cyber-cyan/30 text-xs font-semibold text-cyber-cyan hover:bg-cyber-cyan/20 transition"
              >
                Open Video <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Interactive Quiz Check declarative block
  if (tag === 'div' && el.getAttribute('data-block') === 'quiz-check') {
    const question = el.getAttribute('data-question') || 'Knowledge Check';
    let options: string[] = ['Option A', 'Option B'];
    try {
      const parsed = JSON.parse(el.getAttribute('data-options') || '[]');
      if (Array.isArray(parsed) && parsed.length >= 2) options = parsed.map(String);
    } catch {
      // keep fallback
    }
    const correctIndex = Number(el.getAttribute('data-correct') || 0);
    const explanation = el.getAttribute('data-explanation') || '';
    return (
      <InteractiveQuizCheckCard
        key={key}
        question={question}
        options={options}
        correctIndex={correctIndex}
        explanation={explanation}
      />
    );
  }

  // Callout / Warning / Steps / Exercise block
  if (tag === 'div' && el.hasAttribute('data-callout')) {
    const variant = el.getAttribute('data-callout') || 'info';
    const title = el.getAttribute('data-title') || 'Note';
    const meta = CALLOUT_VIEW_META[variant] || CALLOUT_VIEW_META.info;
    const IconComp = meta.Icon;
    const inner = Array.from(el.childNodes).map((child, idx) => renderDomNode(child, `${key}-${idx}`, headingSeen));
    return (
      <div key={key} className={cn('my-6 rounded-xl border p-5', meta.border)}>
        <div className={cn('flex items-center gap-2 text-xs font-bold uppercase tracking-wider mb-2', meta.titleColor)}>
          <IconComp className="w-4 h-4 shrink-0" />
          <span>{title}</span>
        </div>
        <div className="text-slate-200 [&>*:last-child]:mb-0">{inner}</div>
      </div>
    );
  }

  // Enhanced Code Block (<pre><code>)
  if (tag === 'pre') {
    const codeEl = el.querySelector('code');
    const cls = codeEl?.getAttribute('class') || '';
    const langMatch = cls.match(/language-([a-z0-9_-]+)/i);
    const language = el.getAttribute('data-language') || (langMatch ? langMatch[1] : 'plaintext');
    const terminal = el.getAttribute('data-terminal') === 'true';
    const filename = el.getAttribute('data-filename') || undefined;
    const codeText = (codeEl ? codeEl.textContent : el.textContent) || '';
    return <CodeBlockViewer key={key} code={codeText} language={language} terminal={terminal} filename={filename} />;
  }

  // Collapsible details/summary
  if (tag === 'details') {
    const summaryEl = el.querySelector('summary');
    const summaryText = el.getAttribute('data-title') || summaryEl?.textContent || 'Expand Section';
    const bodyNodes = Array.from(el.childNodes)
      .filter((c) => !(c.nodeType === Node.ELEMENT_NODE && (c as Element).tagName.toLowerCase() === 'summary'))
      .map((c, idx) => renderDomNode(c, `${key}-d-${idx}`, headingSeen));

    return (
      <details
        key={key}
        open={el.hasAttribute('open')}
        className="my-5 rounded-xl border border-white/10 bg-white/[0.02] overflow-hidden group"
      >
        <summary className="cursor-pointer select-none px-4 py-3 bg-white/[0.04] hover:bg-white/[0.07] text-sm font-bold text-white flex items-center gap-2 list-none">
          <ChevronRight className="w-4 h-4 text-cyber-cyan transition-transform group-open:rotate-90" />
          <span>{summaryText}</span>
        </summary>
        <div className="p-4 text-slate-300 border-t border-white/10 [&>*:last-child]:mb-0">{bodyNodes}</div>
      </details>
    );
  }

  // Figure with image + caption
  if (tag === 'figure') {
    const imgEl = el.querySelector('img');
    const capEl = el.querySelector('figcaption');
    const src = el.getAttribute('data-src') || imgEl?.getAttribute('src') || '';
    if (!isSafeUrl(src)) return null;
    const alt = el.getAttribute('data-alt') || imgEl?.getAttribute('alt') || 'Lesson illustration';
    const caption = el.getAttribute('data-caption') || capEl?.textContent || '';
    return (
      <figure key={key} className="my-6 rounded-xl border border-white/10 bg-[#060c1a] p-3 not-prose">
        <img src={src} alt={alt} loading="lazy" className="w-full max-h-[520px] object-contain rounded-lg bg-black/40" />
        {caption && <figcaption className="mt-2.5 text-center text-xs text-slate-400">{caption}</figcaption>}
      </figure>
    );
  }

  // Task checklist item
  if (tag === 'li' && el.getAttribute('data-type') === 'taskItem') {
    const checked = el.getAttribute('data-checked') === 'true';
    const children = Array.from(el.childNodes).map((child, idx) => renderDomNode(child, `${key}-${idx}`, headingSeen));
    return (
      <li key={key} data-type="taskItem" className="flex items-start gap-2.5 my-1.5 list-none">
        <span className={cn('mt-1 shrink-0', checked ? 'text-cyber-cyan' : 'text-slate-500')}>
          {checked ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
        </span>
        <div className={cn('flex-1 [&>p]:mb-1', checked && 'line-through text-slate-500')}>{children}</div>
      </li>
    );
  }

  // Task checklist container
  if (tag === 'ul' && el.getAttribute('data-type') === 'taskList') {
    const children = Array.from(el.childNodes).map((child, idx) => renderDomNode(child, `${key}-${idx}`, headingSeen));
    return (
      <ul key={key} data-type="taskList" className="my-4 space-y-1.5 list-none pl-0">
        {children}
      </ul>
    );
  }

  const children = Array.from(el.childNodes).map((child, idx) => renderDomNode(child, `${key}-${idx}`, headingSeen));
  const style = parseSafeInlineStyle(el.getAttribute('style'));

  if (tag === 'br') return <br key={key} />;
  if (tag === 'hr') return <hr key={key} className="my-8 border-white/10" />;

  if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4') {
    const plainText = (el.textContent || '').trim();
    const base = `sec-${slugify(plainText || key)}`;
    const count = headingSeen.get(base) || 0;
    headingSeen.set(base, count + 1);
    const id = count === 0 ? base : `${base}-${count}`;
    const Tag = tag as 'h1' | 'h2' | 'h3' | 'h4';
    return (
      <Tag key={key} id={id} style={style}>
        {children}
      </Tag>
    );
  }

  if (tag === 'a') {
    const href = el.getAttribute('href') || '';
    if (!isSafeUrl(href)) {
      return (
        <span key={key} className="text-cyber-cyan underline">
          {children}
        </span>
      );
    }
    return (
      <a
        key={key}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        style={style}
        className="text-cyber-cyan underline hover:text-white transition-colors"
      >
        {children}
      </a>
    );
  }

  if (tag === 'img') {
    const src = el.getAttribute('src') || '';
    if (!isSafeUrl(src)) return null;
    const alt = el.getAttribute('alt') || 'Lesson illustration';
    return (
      <img
        key={key}
        src={src}
        alt={alt}
        loading="lazy"
        className="max-w-full h-auto max-h-[560px] object-contain rounded-xl border border-white/10 my-5 bg-black/20"
      />
    );
  }

  if (tag === 'table') {
    return (
      <div key={key} className="overflow-x-auto my-6 rounded-xl border border-white/10">
        <table className="w-full border-collapse text-sm">{children}</table>
      </div>
    );
  }

  if (tag === 'th') {
    return (
      <th key={key} style={style} className="bg-cyber-cyan/10 text-white font-bold p-3 border border-white/10 text-left">
        {children}
      </th>
    );
  }

  if (tag === 'td') {
    return (
      <td key={key} style={style} className="p-3 border border-white/10 text-gray-300 align-top">
        {children}
      </td>
    );
  }

  const Tag = tag as keyof React.JSX.IntrinsicElements;
  return (
    <Tag key={key} style={style}>
      {children}
    </Tag>
  );
}

interface SafeRichContentProps {
  html?: string;
  markdownFallback?: string;
  className?: string;
}

export const SafeRichContent = ({ html, markdownFallback, className = '' }: SafeRichContentProps) => {
  const isHtmlContent = Boolean(html && /<[a-z][\s\S]*>/i.test(html.trim()));

  const parsedNodes = useMemo(() => {
    if (!isHtmlContent || !html) return null;
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(html, 'text/html');
      const headingSeen = new Map<string, number>();
      return Array.from(doc.body.childNodes).map((node, idx) => renderDomNode(node, `rc-${idx}`, headingSeen));
    } catch {
      return null;
    }
  }, [html, isHtmlContent]);

  if (parsedNodes) {
    return <div className={`prose prose-invert prose-cyber max-w-none ${className}`}>{parsedNodes}</div>;
  }

  return (
    <div className={`prose prose-invert prose-cyber max-w-none ${className}`}>
      <ReactMarkdown>{markdownFallback || html || ''}</ReactMarkdown>
    </div>
  );
};
