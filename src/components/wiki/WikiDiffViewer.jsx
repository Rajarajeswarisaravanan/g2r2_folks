import React from 'react';
import { buildSideBySideRows, computeLineDiff } from '../../lib/wikiService';

export default function WikiDiffViewer({
  oldText,
  newText,
  oldLabel = 'Current',
  newLabel = 'Proposed',
  sideBySide = true,
}) {
  const diffLines = React.useMemo(
    () => computeLineDiff(oldText, newText),
    [oldText, newText]
  );

  const hasChanges = diffLines.some((d) => d.type !== 'equal');

  if (!hasChanges) {
    return (
      <div className="rounded-xl border border-stone-200 bg-stone-50 p-4 text-xs text-stone-500 text-center">
        No line changes detected between {oldLabel} and {newLabel}.
      </div>
    );
  }

  if (sideBySide) {
    const rows = buildSideBySideRows(diffLines);
    return (
      <div className="rounded-xl border border-stone-200 overflow-hidden bg-white text-xs font-mono max-w-full">
        <div className="hidden sm:grid sm:grid-cols-2 border-b border-stone-200 bg-stone-50 text-[11px] font-sans font-semibold text-stone-600">
          <div className="px-3 py-2 border-r border-stone-200">{oldLabel}</div>
          <div className="px-3 py-2">{newLabel}</div>
        </div>
        <div className="max-h-80 overflow-y-auto overflow-x-hidden divide-y divide-stone-100">
          {rows.map((r, idx) => (
            <div key={idx} className="grid grid-cols-1 sm:grid-cols-2">
              <div
                className={`px-3 py-1 sm:border-r border-stone-200 whitespace-pre-wrap break-all sm:break-words min-w-0 flex gap-2 ${
                  r.left?.type === 'remove'
                    ? 'bg-rose-50 text-rose-900'
                    : r.left
                    ? 'bg-white text-stone-600'
                    : 'bg-stone-50/60'
                }`}
              >
                <span className="w-6 shrink-0 text-[10px] text-stone-400 select-none">
                  {r.left?.oldNum ?? ''}
                </span>
                <span className="flex-1 min-w-0">
                  {r.left?.type === 'remove' ? `- ${r.left.text}` : r.left?.text ?? ''}
                </span>
              </div>

              <div
                className={`px-3 py-1 whitespace-pre-wrap break-all sm:break-words min-w-0 flex gap-2 ${
                  r.right?.type === 'add'
                    ? 'bg-emerald-50 text-emerald-900'
                    : r.right
                    ? 'bg-white text-stone-600'
                    : 'bg-stone-50/60'
                }`}
              >
                <span className="w-6 shrink-0 text-[10px] text-stone-400 select-none">
                  {r.right?.newNum ?? ''}
                </span>
                <span className="flex-1 min-w-0">
                  {r.right?.type === 'add' ? `+ ${r.right.text}` : r.right?.text ?? ''}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-stone-200 overflow-hidden bg-white text-xs font-mono max-h-80 overflow-y-auto divide-y divide-stone-100">
      {diffLines.map((line, idx) => (
        <div
          key={idx}
          className={`px-3 py-1 whitespace-pre-wrap break-words flex gap-2 ${
            line.type === 'add'
              ? 'bg-emerald-50 text-emerald-900'
              : line.type === 'remove'
              ? 'bg-rose-50 text-rose-900'
              : 'text-stone-600'
          }`}
        >
          <span className="w-5 shrink-0 text-stone-400 select-none">
            {line.type === 'add' ? '+' : line.type === 'remove' ? '-' : ' '}
          </span>
          <span className="flex-1">{line.text || ' '}</span>
        </div>
      ))}
    </div>
  );
}
