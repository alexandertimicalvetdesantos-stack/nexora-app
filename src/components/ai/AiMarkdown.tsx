import React, { useState } from 'react';
import { Check, Copy, ExternalLink } from 'lucide-react';

export function isSafeExternalUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Match **bold**, `code`, [label](url), or *italic*
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\)|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${idx++}`;
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key} className="font-semibold text-gray-900 dark:text-white">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          className="px-1.5 py-0.5 rounded bg-purple-100/80 dark:bg-purple-900/40 text-purple-900 dark:text-purple-200 font-mono text-[0.85em]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('[') && token.includes('](') && token.endsWith(')')) {
      const splitAt = token.indexOf('](');
      const label = token.slice(1, splitAt);
      const url = token.slice(splitAt + 2, -1);
      if (isSafeExternalUrl(url)) {
        nodes.push(
          <a
            key={key}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-0.5 text-purple-600 dark:text-purple-300 underline decoration-purple-400/60 hover:text-pink-600"
          >
            {label}
            <ExternalLink className="w-3 h-3 inline shrink-0" />
          </a>
        );
      } else {
        nodes.push(label);
      }
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={key} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else {
      nodes.push(token);
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div className="my-2.5 rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700 bg-gray-950 text-gray-100">
      <div className="flex items-center justify-between px-3 py-1.5 bg-gray-900 border-b border-gray-800 text-[11px] text-gray-400">
        <span className="font-mono uppercase tracking-wider">{lang || 'code'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-gray-800 hover:bg-gray-700 text-gray-200 transition-colors cursor-pointer"
        >
          {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="p-3 overflow-x-auto text-xs leading-relaxed font-mono">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|') || !trimmed.includes('-')) return false;
  const cells = splitTableRow(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

export function AiMarkdown({ content }: { content: string }) {
  const blocks: React.ReactNode[] = [];
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1; // skip closing ```
      blocks.push(<CodeBlock key={`b-${blockKey++}`} lang={lang} code={codeLines.join('\n')} />);
      continue;
    }

    // Markdown table
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(lines[i]);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      const key = `b-${blockKey++}`;
      blocks.push(
        <div
          key={key}
          className="my-2.5 overflow-x-auto rounded-xl border border-purple-200/80 dark:border-purple-800/60 bg-white dark:bg-gray-900/70"
        >
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-gradient-to-r from-purple-600/10 via-pink-500/10 to-orange-500/10 border-b border-purple-200/80 dark:border-purple-800/60">
                {headers.map((h, ci) => (
                  <th
                    key={`${key}-h-${ci}`}
                    className="px-3.5 py-2 font-semibold text-gray-900 dark:text-white whitespace-nowrap"
                  >
                    {renderInline(h, `${key}-hi-${ci}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {rows.map((row, ri) => (
                <tr
                  key={`${key}-r-${ri}`}
                  className="hover:bg-purple-50/40 dark:hover:bg-purple-900/15 transition-colors"
                >
                  {headers.map((_, ci) => (
                    <td
                      key={`${key}-c-${ri}-${ci}`}
                      className={`px-3.5 py-2 text-gray-700 dark:text-gray-200 ${
                        ci === 0 ? 'font-medium text-gray-900 dark:text-white whitespace-nowrap' : ''
                      }`}
                    >
                      {renderInline(row[ci] ?? '', `${key}-ci-${ri}-${ci}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      const key = `b-${blockKey++}`;
      const cls =
        level === 1
          ? 'text-base font-bold text-gray-900 dark:text-white mt-3 mb-1.5'
          : level === 2
            ? 'text-sm font-bold text-gray-900 dark:text-white mt-2.5 mb-1'
            : 'text-sm font-semibold text-gray-800 dark:text-gray-100 mt-2 mb-1';
      blocks.push(
        <div key={key} className={cls}>
          {renderInline(text, key)}
        </div>
      );
      i += 1;
      continue;
    }

    // Unordered list
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i += 1;
      }
      const key = `b-${blockKey++}`;
      blocks.push(
        <ul key={key} className="my-1.5 pl-4 space-y-1 list-disc marker:text-purple-500">
          {items.map((item, idx) => (
            <li key={`${key}-${idx}`} className="leading-relaxed">
              {renderInline(item, `${key}-i-${idx}`)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+[.)]\s+/, ''));
        i += 1;
      }
      const key = `b-${blockKey++}`;
      blocks.push(
        <ol key={key} className="my-1.5 pl-5 space-y-1 list-decimal marker:text-purple-500 marker:font-medium">
          {items.map((item, idx) => (
            <li key={`${key}-${idx}`} className="leading-relaxed">
              {renderInline(item, `${key}-i-${idx}`)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph (consume until blank line or structural block)
    const paraLines: string[] = [line];
    i += 1;
    while (i < lines.length) {
      const nextTrim = lines[i].trim();
      if (
        !nextTrim ||
        nextTrim.startsWith('```') ||
        /^#{1,3}\s+/.test(nextTrim) ||
        /^[-*•]\s+/.test(nextTrim) ||
        /^\d+[.)]\s+/.test(nextTrim) ||
        (nextTrim.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(lines[i]);
      i += 1;
    }
    const key = `b-${blockKey++}`;
    blocks.push(
      <p key={key} className="my-1.5 leading-relaxed whitespace-pre-wrap break-words">
        {paraLines.map((pl, pi) => (
          <React.Fragment key={`${key}-l-${pi}`}>
            {pi > 0 && <br />}
            {renderInline(pl, `${key}-p-${pi}`)}
          </React.Fragment>
        ))}
      </p>
    );
  }

  return <div className="text-[13.5px] sm:text-sm text-gray-800 dark:text-gray-100">{blocks}</div>;
}
