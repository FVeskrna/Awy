import React from 'react';
import { useGifts } from '../hooks/useGifts';
import { totalsByCurrency } from '../giftUtils';

export const GiftsWidget: React.FC<{ isEditMode: boolean }> = ({ isEditMode }) => {
  const { recipients } = useGifts();
  const shown = [...recipients].sort((a, b) => b.ideas.length - a.ideas.length).slice(0, 4);

  const open = (hash: string) => {
    if (!isEditMode) window.location.hash = hash;
  };

  return (
    <div className="h-full flex flex-col gap-2" onClick={() => open('#gifts')}>
      {shown.map(r => {
        const totals = totalsByCurrency(r.ideas);
        return (
          <button
            key={r.id}
            onClick={e => { e.stopPropagation(); open(`#gifts?person=${encodeURIComponent(r.id)}`); }}
            className="flex items-center gap-2.5 p-2.5 rounded-xl bg-workspace-sidebar/30 border border-workspace-border/20 min-w-0 text-left hover:border-workspace-accent/40 transition-colors"
          >
            <span className="text-[10px] font-bold text-workspace-text truncate flex-1">{r.name}</span>
            {totals.length > 0 && (
              <span className="text-[9px] font-medium text-workspace-secondary tabular-nums truncate max-w-[45%]">{totals.join(' + ')}</span>
            )}
            <span className="text-[8px] font-black uppercase tracking-widest text-workspace-accent shrink-0 px-1.5 py-0.5 bg-workspace-selection rounded tabular-nums">
              {r.ideas.length}
            </span>
          </button>
        );
      })}
      {shown.length === 0 && (
        <div className="h-full flex items-center justify-center opacity-30 text-[9px] font-black uppercase tracking-widest">No people yet</div>
      )}
    </div>
  );
};
