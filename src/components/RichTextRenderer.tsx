import { Fragment, type ReactNode } from 'react';

function renderInlineBold(text: string): ReactNode[] {
  const segments = text.split(/(\*\*[^*]+\*\*)/g);
  return segments.map((seg, idx) => {
    if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900 dark:text-white">
          {seg.slice(2, -2)}
        </strong>
      );
    }
    return <Fragment key={idx}>{seg}</Fragment>;
  });
}

export function RichTextRenderer({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);
  const blocks: ReactNode[] = [];
  let listBuffer: string[] = [];

  const flushList = (keyBase: string) => {
    if (listBuffer.length === 0) return;
    blocks.push(
      <ul key={keyBase} className="list-disc pl-5 space-y-1.5 text-slate-700 dark:text-slate-300">
        {listBuffer.map((item, i) => (
          <li key={i} className="leading-relaxed">
            {renderInlineBold(item)}
          </li>
        ))}
      </ul>
    );
    listBuffer = [];
  };

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(`list-${index}`);
      return;
    }
    if (line.startsWith('- ') || line.startsWith('* ')) {
      listBuffer.push(line.slice(2));
      return;
    }
    flushList(`list-${index}`);
    if (line.startsWith('### ')) {
      blocks.push(
        <h3 key={`h3-${index}`} className="text-base font-semibold text-slate-900 dark:text-white pt-2">
          {renderInlineBold(line.slice(4))}
        </h3>
      );
      return;
    }
    if (line.startsWith('## ')) {
      blocks.push(
        <h2 key={`h2-${index}`} className="text-lg font-semibold text-slate-900 dark:text-white pt-2">
          {renderInlineBold(line.slice(3))}
        </h2>
      );
      return;
    }
    blocks.push(
      <p key={`p-${index}`} className="leading-relaxed text-slate-700 dark:text-slate-300">
        {renderInlineBold(line)}
      </p>
    );
  });

  flushList('list-end');

  return <div className="space-y-3 text-sm sm:text-base">{blocks}</div>;
}
