import React, { useState, useRef, useCallback, useEffect } from 'react';
import { ShapeItem as ShapeItemType } from '../types';
import { CanvasTransform } from '../hooks/useCanvasTransform';

const MIN_SIZE = 20;

// Predefined fill swatches (semi-transparent pastels + transparent)
const FILLS = [
  { label: 'None',   value: 'transparent',          cls: 'bg-transparent border border-workspace-border' },
  { label: 'Yellow', value: 'rgba(253,224,71,0.25)', cls: 'bg-yellow-200/50' },
  { label: 'Orange', value: 'rgba(251,146,60,0.25)', cls: 'bg-orange-200/50' },
  { label: 'Pink',   value: 'rgba(249,168,212,0.25)',cls: 'bg-pink-200/50' },
  { label: 'Blue',   value: 'rgba(147,197,253,0.25)',cls: 'bg-blue-200/50' },
  { label: 'Teal',   value: 'rgba(94,234,212,0.25)', cls: 'bg-teal-200/50' },
  { label: 'Green',  value: 'rgba(134,239,172,0.25)',cls: 'bg-green-200/50' },
  { label: 'Purple', value: 'rgba(196,181,253,0.25)',cls: 'bg-purple-200/50' },
];

const STROKES = [
  { label: 'None',  value: 'transparent', cls: 'bg-transparent border border-workspace-border' },
  { label: 'Light', value: '#cbd5e1',     cls: 'bg-slate-300' },
  { label: 'Gray',  value: '#64748b',     cls: 'bg-slate-500' },
  { label: 'Dark',  value: '#1e293b',     cls: 'bg-slate-800' },
  { label: 'Blue',  value: '#2471ED',     cls: 'bg-blue-500' },
  { label: 'Red',   value: '#ef4444',     cls: 'bg-red-500' },
];

type HandleDir = 'nw' | 'ne' | 'sw' | 'se';

interface HandleOrigin {
  dir: HandleDir;
  mx: number; my: number; // mouse start
  ox: number; oy: number; // item x/y start
  ow: number; oh: number; // item w/h start
}

interface Props {
  item: ShapeItemType;
  transform: CanvasTransform;
  onUpdate: (updated: ShapeItemType) => void;
  onDelete: () => void;
  onContextMenu: (screenX: number, screenY: number) => void;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}

export const ShapeItem: React.FC<Props> = ({
  item, transform, onUpdate, onDelete, onContextMenu, selectedId, onSelect,
}) => {
  const isSelected = selectedId === item.id;
  const [isDragging, setIsDragging] = useState(false);
  const dragOffset = useRef({ x: 0, y: 0 });
  const resizing = useRef<HandleOrigin | null>(null);

  const fillColor  = item.fillColor  ?? 'rgba(147,197,253,0.25)';
  const strokeColor = item.strokeColor ?? '#94a3b8';

  // Dismiss color toolbar on outside click when selected
  useEffect(() => {
    if (!isSelected) return;
    const handler = (e: MouseEvent) => {
      const el = document.getElementById(`shape-toolbar-${item.id}`);
      if (el && !el.contains(e.target as Node)) onSelect(null);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [isSelected, item.id, onSelect]);

  // ── Drag (move) ─────────────────────────────────────────────────────────────
  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    onSelect(item.id);
    dragOffset.current = {
      x: e.clientX - (item.x * transform.scale + transform.x),
      y: e.clientY - (item.y * transform.scale + transform.y),
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setIsDragging(true);
  }, [item.x, item.y, transform, onSelect, item.id]);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (resizing.current) {
      e.stopPropagation();
      const { dir, mx, my, ox, oy, ow, oh } = resizing.current;
      const dx = (e.clientX - mx) / transform.scale;
      const dy = (e.clientY - my) / transform.scale;
      let nx = ox, ny = oy, nw = ow, nh = oh;

      if (dir.includes('e')) nw = Math.max(MIN_SIZE, ow + dx);
      if (dir.includes('s')) nh = Math.max(MIN_SIZE, oh + dy);
      if (dir.includes('w')) { nw = Math.max(MIN_SIZE, ow - dx); nx = ox + (ow - nw); }
      if (dir.includes('n')) { nh = Math.max(MIN_SIZE, oh - dy); ny = oy + (oh - nh); }

      onUpdate({ ...item, x: nx, y: ny, width: nw, height: nh });
      return;
    }
    if (isDragging) {
      e.stopPropagation();
      onUpdate({
        ...item,
        x: (e.clientX - dragOffset.current.x - transform.x) / transform.scale,
        y: (e.clientY - dragOffset.current.y - transform.y) / transform.scale,
      });
    }
  }, [isDragging, item, transform, onUpdate]);

  const handlePointerUp = useCallback((e: React.PointerEvent) => {
    if (!isDragging && !resizing.current) return;
    e.stopPropagation();
    setIsDragging(false);
    resizing.current = null;
  }, [isDragging]);

  const startResize = useCallback((e: React.PointerEvent, dir: HandleDir) => {
    e.stopPropagation();
    resizing.current = {
      dir, mx: e.clientX, my: e.clientY,
      ox: item.x, oy: item.y, ow: item.width, oh: item.height,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }, [item]);

  const sharedStyle: React.CSSProperties = {
    position: 'absolute',
    left: item.x,
    top: item.y,
    width: item.width,
    height: item.height,
    cursor: isDragging ? 'grabbing' : 'grab',
    userSelect: 'none',
    touchAction: 'none',
    boxSizing: 'border-box',
  };

  const HANDLE_CLS = 'absolute w-2.5 h-2.5 rounded-sm bg-white border-2 border-workspace-accent shadow-sm hover:scale-125 transition-transform';

  const ResizeHandle = ({ dir, style }: { dir: HandleDir; style: React.CSSProperties }) => (
    <div
      style={{
        ...style,
        position: 'absolute',
        width: 10,
        height: 10,
        zIndex: 10,
        cursor: dir === 'nw' || dir === 'se' ? 'nwse-resize' : 'nesw-resize',
      }}
      className={HANDLE_CLS}
      onPointerDown={e => startResize(e, dir)}
    />
  );

  return (
    <>
      <div
        style={{
          ...sharedStyle,
          background: fillColor,
          border: strokeColor !== 'transparent' ? `2px solid ${strokeColor}` : 'none',
          borderRadius: item.shape === 'ellipse' ? '50%' : '6px',
          boxShadow: isSelected ? '0 0 0 2px #2471ED55' : undefined,
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onContextMenu={e => { e.preventDefault(); e.stopPropagation(); onContextMenu(e.clientX, e.clientY); }}
      />

      {/* Resize handles — only when selected and not ellipse (ellipse corners are awkward) */}
      {isSelected && (
        <>
          {item.shape === 'rectangle' && (
            <>
              <ResizeHandle dir="nw" style={{ left: item.x - 5, top: item.y - 5 }} />
              <ResizeHandle dir="ne" style={{ left: item.x + item.width - 5, top: item.y - 5 }} />
              <ResizeHandle dir="sw" style={{ left: item.x - 5, top: item.y + item.height - 5 }} />
              <ResizeHandle dir="se" style={{ left: item.x + item.width - 5, top: item.y + item.height - 5 }} />
            </>
          )}
          {item.shape === 'ellipse' && (
            <ResizeHandle dir="se" style={{ left: item.x + item.width - 5, top: item.y + item.height - 5 }} />
          )}

          {/* Color toolbar */}
          <div
            id={`shape-toolbar-${item.id}`}
            style={{
              position: 'absolute',
              left: item.x,
              top: item.y - 48,
              zIndex: 100,
            }}
            onPointerDown={e => e.stopPropagation()}
            className="flex items-center gap-1 px-2 py-1.5 bg-workspace-panel border border-workspace-border/60 rounded-xl shadow-lg"
          >
            {/* Fill swatches */}
            <span className="text-[8px] font-black uppercase tracking-widest text-workspace-secondary mr-1">Fill</span>
            {FILLS.map(f => (
              <button
                key={f.value}
                title={f.label}
                onClick={() => onUpdate({ ...item, fillColor: f.value })}
                className={`w-4 h-4 rounded-full border transition-transform hover:scale-110 ${f.cls} ${fillColor === f.value ? 'ring-2 ring-workspace-accent ring-offset-1 scale-110' : ''}`}
              />
            ))}

            <div className="w-px h-4 bg-workspace-border/40 mx-1" />

            {/* Stroke swatches */}
            <span className="text-[8px] font-black uppercase tracking-widest text-workspace-secondary mr-1">Border</span>
            {STROKES.map(s => (
              <button
                key={s.value}
                title={s.label}
                onClick={() => onUpdate({ ...item, strokeColor: s.value })}
                className={`w-4 h-4 rounded-full border transition-transform hover:scale-110 ${s.cls} ${strokeColor === s.value ? 'ring-2 ring-workspace-accent ring-offset-1 scale-110' : ''}`}
              />
            ))}
          </div>
        </>
      )}
    </>
  );
};
