import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { parseMarkdownBlocks, sanitizeExternalUrl } from '../../utils/platform';

export function PulseChatLogo({ size = 32 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-label="PulseChat logo"
      className="shrink-0"
    >
      <path
        d="M24 4C12.954 4 4 12.735 4 23.51c0 3.74 1.078 7.235 2.946 10.203L4.4 43.2l9.776-2.517A20.14 20.14 0 0 0 24 43.02c11.046 0 20-8.735 20-19.51C44 12.735 35.046 4 24 4Z"
        fill="#25D366"
      />
      <path
        d="M12.5 24h4.5l2.7-6.8 4.4 13.6 3.7-9.6 2.2 2.8H35.5"
        stroke="#FFFFFF"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function CortexAiIcon({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <linearGradient id="cortexRingGrad" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#00C4FF" />
          <stop offset="50%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#00A884" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="16" r="11.5" stroke="url(#cortexRingGrad)" strokeWidth="4.2" />
      <circle cx="16" cy="16" r="4" fill="url(#cortexRingGrad)" opacity="0.22" />
    </svg>
  );
}

export function ReadReceiptTicks({
  status,
  className = '',
}: {
  status: 'sent' | 'delivered' | 'read';
  className?: string;
}) {
  const color = status === 'read' ? '#53bdeb' : 'currentColor';
  if (status === 'sent') {
    return (
      <svg width="16" height="11" viewBox="0 0 16 11" fill="none" className={className} aria-label="Sent">
        <path
          d="M11.071.653a.457.457 0 0 0-.304-.102.493.493 0 0 0-.381.178l-6.19 7.636-2.405-2.272a.463.463 0 0 0-.336-.146.47.47 0 0 0-.343.146l-.311.31a.445.445 0 0 0-.14.337c0 .136.047.25.14.343l2.996 2.996a.724.724 0 0 0 .501.203.697.697 0 0 0 .546-.266l6.672-8.417a.497.497 0 0 0 .108-.299.441.441 0 0 0-.19-.374l-.363-.273Z"
          fill={color}
        />
      </svg>
    );
  }
  return (
    <svg
      width="16"
      height="11"
      viewBox="0 0 16 11"
      fill="none"
      className={className}
      aria-label={status === 'read' ? 'Read' : 'Delivered'}
    >
      <path
        d="M11.071.653a.457.457 0 0 0-.304-.102.493.493 0 0 0-.381.178l-6.19 7.636-2.405-2.272a.463.463 0 0 0-.336-.146.47.47 0 0 0-.343.146l-.311.31a.445.445 0 0 0-.14.337c0 .136.047.25.14.343l2.996 2.996a.724.724 0 0 0 .501.203.697.697 0 0 0 .546-.266l6.672-8.417a.497.497 0 0 0 .108-.299.441.441 0 0 0-.19-.374l-.363-.273Zm3.67 0a.457.457 0 0 0-.304-.102.493.493 0 0 0-.381.178l-6.19 7.636-1.01-.955-.646.797 1.38 1.38a.724.724 0 0 0 .501.203.697.697 0 0 0 .546-.266l6.672-8.417a.497.497 0 0 0 .108-.299.441.441 0 0 0-.19-.374l-.486-.781Z"
        fill={color}
      />
    </svg>
  );
}

export function BubbleTailLeft({ className = 'text-white dark:text-[#202c33]' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 8 13"
      width="8"
      height="13"
      className={`absolute top-0 -left-2 ${className}`}
      aria-hidden="true"
    >
      <path opacity="0.13" fill="#000000" d="M1.533 3.568 8 12.193V1H2.812C1.042 1 .474 2.156 1.533 3.568z" />
      <path fill="currentColor" d="M1.533 2.568 8 11.193V0H2.812C1.042 0 .474 1.156 1.533 2.568z" />
    </svg>
  );
}

export function BubbleTailRight({ className = 'text-[#d9fdd3] dark:text-[#005c4b]' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 8 13"
      width="8"
      height="13"
      className={`absolute top-0 -right-2 ${className}`}
      aria-hidden="true"
    >
      <path opacity="0.13" fill="#000000" d="M5.188 1H0v11.193l6.467-8.625C7.526 2.156 6.958 1 5.188 1z" />
      <path fill="currentColor" d="M5.188 0H0v11.193l6.467-8.625C7.526 1.156 6.958 0 5.188 0z" />
    </svg>
  );
}

export const WHATSAPP_DOODLE_SVG = `url("data:image/svg+xml,%3Csvg width='160' height='160' viewBox='0 0 160 160' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' stroke='%238c8478' stroke-width='1.1' stroke-opacity='0.14'%3E%3Ccircle cx='24' cy='24' r='8'/%3E%3Cpath d='M62 18l8 14H54l8-14z'/%3E%3Crect x='110' y='16' width='16' height='12' rx='3'/%3E%3Cpath d='M22 72c0-5 4-9 9-9s9 4 9 9-4 9-9 9-9-4-9-9z'/%3E%3Cpath d='M78 76l4-10 4 10 10 4-10 4-4 10-4-10-10-4 10-4z'/%3E%3Cpath d='M122 68h18v12h-10l-4 4v-4h-4V68z'/%3E%3Cpath d='M24 126l12-8v16l-12-8z'/%3E%3Ccircle cx='78' cy='128' r='7'/%3E%3Cpath d='M118 122c3-4 9-4 12 0s3 10-1 14l-5 4-5-4c-4-4-4-10-1-14z'/%3E%3C/g%3E%3C/svg%3E")`;

export function AvatarCircle({
  initials,
  color,
  photoURL,
  size = 44,
  alt = 'Avatar',
}: {
  initials: string;
  color: string;
  photoURL?: string;
  size?: number;
  alt?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  if (photoURL && !imgFailed) {
    return (
      <img
        src={photoURL}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        style={{ width: size, height: size }}
        className="rounded-full object-cover shrink-0 bg-[#dfe5e7]"
      />
    );
  }

  return (
    <div
      style={{
        width: size,
        height: size,
        backgroundColor: color || '#00a884',
        fontSize: Math.max(12, Math.round(size * 0.36)),
      }}
      className="rounded-full flex items-center justify-center text-white font-semibold shrink-0 select-none"
      aria-label={alt}
    >
      {initials.slice(0, 2).toUpperCase()}
    </div>
  );
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      tokens.push(text.slice(lastIdx, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      tokens.push(
        <strong key={keyIdx++} className="font-semibold">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      tokens.push(
        <em key={keyIdx++} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      tokens.push(
        <code
          key={keyIdx++}
          className="px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/10 font-mono text-[12.5px]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('[')) {
      const m = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (m) {
        const safeHref = sanitizeExternalUrl(m[2]);
        if (safeHref) {
          tokens.push(
            <a
              key={keyIdx++}
              href={safeHref}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#027eb5] dark:text-[#53bdeb] underline hover:opacity-80"
            >
              {m[1]}
            </a>
          );
        } else {
          tokens.push(m[1]);
        }
      } else {
        tokens.push(token);
      }
    }
    lastIdx = regex.lastIndex;
  }

  if (lastIdx < text.length) {
    tokens.push(text.slice(lastIdx));
  }
  return tokens;
}

function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="my-2 rounded-lg overflow-hidden border border-[#d1d7db] dark:border-[#2a3942] bg-[#111b21] text-[#e9edef]">
      <div className="flex items-center justify-between px-3 py-1.5 bg-[#202c33] text-[11px] text-[#aebac1]">
        <span className="font-mono">{language}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1 hover:text-white transition-colors"
          aria-label="Copy code block"
        >
          {copied ? <Check size={13} className="text-[#00a884]" /> : <Copy size={13} />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="p-3 overflow-x-auto text-[12.5px] leading-relaxed font-mono">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function MarkdownMessage({ content }: { content: string }) {
  const blocks = parseMarkdownBlocks(content);

  return (
    <div className="space-y-2 text-[14.2px] leading-[1.48] text-[#111b21] dark:text-[#e9edef] break-words">
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          const sizeClass =
            block.level === 1
              ? 'text-[16px] font-bold mt-2'
              : block.level === 2
              ? 'text-[15px] font-semibold mt-1.5'
              : 'text-[14.5px] font-semibold mt-1';
          return (
            <div key={idx} className={sizeClass}>
              {renderInlineMarkdown(block.text)}
            </div>
          );
        }
        if (block.type === 'code') {
          return <CodeBlock key={idx} language={block.language} code={block.code} />;
        }
        if (block.type === 'table') {
          return (
            <div key={idx} className="my-2 overflow-x-auto rounded-lg border border-[#d1d7db] dark:border-[#2a3942]">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead className="bg-[#f0f2f5] dark:bg-[#202c33]">
                  <tr>
                    {block.headers.map((h, hIdx) => (
                      <th
                        key={hIdx}
                        className="px-3 py-1.5 font-semibold border-b border-[#d1d7db] dark:border-[#2a3942]"
                      >
                        {renderInlineMarkdown(h)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rIdx) => (
                    <tr
                      key={rIdx}
                      className="border-b last:border-b-0 border-[#e9edef] dark:border-[#2a3942]"
                    >
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="px-3 py-1.5">
                          {renderInlineMarkdown(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        if (block.type === 'blockquote') {
          return (
            <div
              key={idx}
              className="pl-3 py-1 bg-black/[0.04] dark:bg-white/[0.05] rounded-r text-[#54656f] dark:text-[#aebac1] italic"
            >
              {renderInlineMarkdown(block.text)}
            </div>
          );
        }
        if (block.type === 'list') {
          const Tag = block.ordered ? 'ol' : 'ul';
          return (
            <Tag
              key={idx}
              className={`${block.ordered ? 'list-decimal' : 'list-disc'} pl-5 space-y-1`}
            >
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx}>{renderInlineMarkdown(item)}</li>
              ))}
            </Tag>
          );
        }
        return (
          <p key={idx} className="whitespace-pre-wrap">
            {renderInlineMarkdown(block.text)}
          </p>
        );
      })}
    </div>
  );
}
