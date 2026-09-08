import React, { useEffect, useRef } from 'react';
import { ChevronsUp, ChevronsDown, ChevronUp, ChevronDown, Trash2 } from 'lucide-react';

export interface ContextMenuItem {
  label: string;
  icon: React.ReactNode;
  action: () => void;
  danger?: boolean;
  separator?: boolean;
}

interface Props {
  x: number;
  y: number;
  onClose: () => void;
  items: ContextMenuItem[];
}

export const ContextMenu: React.FC<Props> = ({ x, y, onClose, items }) => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleDown = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const handleKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('mousedown', handleDown);
    document.addEventListener('touchstart', handleDown);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleDown);
      document.removeEventListener('touchstart', handleDown);
      document.removeEventListener('keydown', handleKey);
    };
  }, [onClose]);

  // Keep menu inside viewport
  const menuW = 180;
  const menuH = items.length * 34 + 8;
  const left = Math.min(x, window.innerWidth - menuW - 8);
  const top = Math.min(y, window.innerHeight - menuH - 8);

  return (
    <div
      ref={ref}
      style={{ position: 'fixed', left, top, zIndex: 9999, width: menuW }}
      className="bg-workspace-panel border border-workspace-border/60 rounded-xl shadow-xl py-1 overflow-hidden"
      onContextMenu={e => e.preventDefault()}
    >
      {items.map((item, i) => (
        <React.Fragment key={i}>
          {item.separator && i > 0 && (
            <div className="my-1 h-px bg-workspace-border/40 mx-2" />
          )}
          <button
            onClick={() => { item.action(); onClose(); }}
            className={`w-full flex items-center gap-2.5 px-3 py-2 text-[11px] font-bold transition-colors ${
              item.danger
                ? 'text-red-500 hover:bg-red-50'
                : 'text-workspace-text hover:bg-workspace-sidebar'
            }`}
          >
            <span className="w-3.5 flex items-center justify-center shrink-0">{item.icon}</span>
            {item.label}
          </button>
        </React.Fragment>
      ))}
    </div>
  );
};

export function layerMenuItems(
  onBringToFront: () => void,
  onBringForward: () => void,
  onSendBackward: () => void,
  onSendToBack: () => void,
  onDelete: () => void,
): ContextMenuItem[] {
  return [
    { label: 'Bring to Front', icon: <ChevronsUp size={11} />, action: onBringToFront },
    { label: 'Bring Forward',  icon: <ChevronUp size={11} />,   action: onBringForward },
    { label: 'Send Backward',  icon: <ChevronDown size={11} />, action: onSendBackward },
    { label: 'Send to Back',   icon: <ChevronsDown size={11} />, action: onSendToBack },
    { label: 'Delete',         icon: <Trash2 size={11} />,      action: onDelete, danger: true, separator: true },
  ];
}
