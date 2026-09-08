import React, { useRef, useCallback, useState } from 'react';
import {
  WhiteboardItem, StickyItem as StickyItemType, ModuleRefItem as ModuleRefItemType,
  ArrowItem as ArrowItemType, ShapeItem as ShapeItemType, StickyColor, ToolMode,
} from './types';
import { useCanvasTransform, screenToCanvas } from './hooks/useCanvasTransform';
import { StickyItem } from './items/StickyItem';
import { ModuleRefItem } from './items/ModuleRefItem';
import { ArrowItem } from './items/ArrowItem';
import { ShapeItem } from './items/ShapeItem';
import { WhiteboardSidebar } from './WhiteboardSidebar';
import { ContextMenu, layerMenuItems } from './ui/ContextMenu';

const GRID_SIZE = 32;
const ARROW_COLOR = '#64748b';
const SHAPE_DEFAULT_FILL = 'rgba(147,197,253,0.25)';
const SHAPE_DEFAULT_STROKE = '#94a3b8';

interface ContextMenuState { itemId: string; x: number; y: number; }

interface Props {
  items: WhiteboardItem[];
  onUpdateItems: (items: WhiteboardItem[]) => void;
}

// ── z-index helpers ───────────────────────────────────────────────────────────

function maxZ(items: WhiteboardItem[]) {
  return items.length === 0 ? 0 : Math.max(...items.map(i => i.zIndex ?? 0));
}
function minZ(items: WhiteboardItem[]) {
  return items.length === 0 ? 0 : Math.min(...items.map(i => i.zIndex ?? 0));
}

function bringToFront(items: WhiteboardItem[], id: string): WhiteboardItem[] {
  return items.map(i => i.id === id ? { ...i, zIndex: maxZ(items) + 1 } : i);
}
function sendToBack(items: WhiteboardItem[], id: string): WhiteboardItem[] {
  return items.map(i => i.id === id ? { ...i, zIndex: minZ(items) - 1 } : i);
}
function bringForward(items: WhiteboardItem[], id: string): WhiteboardItem[] {
  const sorted = [...items].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));
  const idx = sorted.findIndex(i => i.id === id);
  if (idx >= sorted.length - 1) return items;
  const above = sorted[idx + 1];
  const currZ = sorted[idx].zIndex ?? 0;
  const aboveZ = above.zIndex ?? 0;
  return items.map(i => {
    if (i.id === id) return { ...i, zIndex: aboveZ };
    if (i.id === above.id) return { ...i, zIndex: currZ };
    return i;
  });
}
function sendBackward(items: WhiteboardItem[], id: string): WhiteboardItem[] {
  const sorted = [...items].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));
  const idx = sorted.findIndex(i => i.id === id);
  if (idx <= 0) return items;
  const below = sorted[idx - 1];
  const currZ = sorted[idx].zIndex ?? 0;
  const belowZ = below.zIndex ?? 0;
  return items.map(i => {
    if (i.id === id) return { ...i, zIndex: belowZ };
    if (i.id === below.id) return { ...i, zIndex: currZ };
    return i;
  });
}

// ── Canvas ────────────────────────────────────────────────────────────────────

export const WhiteboardCanvas: React.FC<Props> = ({ items, onUpdateItems }) => {
  const canvasRef = useRef<HTMLDivElement>(null);
  const { transform, isPanning, handleWheel, handlePanStart, handlePanMove, handlePanEnd } =
    useCanvasTransform();

  const [toolMode, setToolMode] = useState<ToolMode>('select');
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [selectedShapeId, setSelectedShapeId] = useState<string | null>(null);

  // Drawing state
  const drawStart = useRef<{ x: number; y: number } | null>(null);
  const [drawCurrent, setDrawCurrent] = useState<{ x: number; y: number } | null>(null);

  // Items sorted ascending by zIndex for rendering
  const sorted = [...items].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));

  // ── Item CRUD ──────────────────────────────────────────────────────────────
  const updateItem = useCallback((updated: WhiteboardItem) => {
    onUpdateItems(items.map(i => i.id === updated.id ? updated : i));
  }, [items, onUpdateItems]);

  const deleteItem = useCallback((id: string) => {
    onUpdateItems(items.filter(i => i.id !== id));
    if (selectedShapeId === id) setSelectedShapeId(null);
  }, [items, onUpdateItems, selectedShapeId]);

  // ── Add sticky ─────────────────────────────────────────────────────────────
  const handleAddSticky = useCallback((color: StickyColor) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    const cx = rect ? rect.width / 2 : 400;
    const cy = rect ? rect.height / 2 : 300;
    const scatter = () => (Math.random() - 0.5) * 60;
    const pos = screenToCanvas(cx + scatter(), cy + scatter(), transform);
    const newItem: StickyItemType = {
      id: `sticky_${Date.now()}`,
      type: 'sticky',
      x: pos.x - 100,
      y: pos.y - 60,
      color,
      content: '',
      zIndex: maxZ(items) + 1,
    };
    onUpdateItems([...items, newItem]);
  }, [items, onUpdateItems, transform]);

  // ── Drag-from-sidebar drop ─────────────────────────────────────────────────
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    try {
      const data = JSON.parse(e.dataTransfer.getData('application/json'));
      if (data.type !== 'module_ref') return;
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const pos = screenToCanvas(e.clientX - rect.left, e.clientY - rect.top, transform);
      const newItem: ModuleRefItemType = {
        id: `ref_${Date.now()}`,
        type: 'module_ref',
        x: pos.x,
        y: pos.y,
        moduleId: data.moduleId,
        refId: data.refId,
        color: data.color,
        zIndex: maxZ(items) + 1,
      };
      onUpdateItems([...items, newItem]);
    } catch { /* malformed drag data */ }
  }, [items, onUpdateItems, transform]);

  // ── Canvas pointer: pan or draw ────────────────────────────────────────────
  const getCanvasPos = useCallback((e: React.PointerEvent) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return screenToCanvas(e.clientX - rect.left, e.clientY - rect.top, transform);
  }, [transform]);

  const handleCanvasPointerDown = useCallback((e: React.PointerEvent) => {
    if (toolMode !== 'select') {
      const pos = getCanvasPos(e);
      if (!pos) return;
      drawStart.current = pos;
      setDrawCurrent(pos);
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      // Dismiss shape selection when starting a draw
      setSelectedShapeId(null);
    } else {
      handlePanStart(e);
      setContextMenu(null);
      setSelectedShapeId(null);
    }
  }, [toolMode, getCanvasPos, handlePanStart]);

  const handleCanvasPointerMove = useCallback((e: React.PointerEvent) => {
    if (toolMode !== 'select' && drawStart.current) {
      const pos = getCanvasPos(e);
      if (pos) setDrawCurrent(pos);
    } else {
      handlePanMove(e);
    }
  }, [toolMode, getCanvasPos, handlePanMove]);

  const handleCanvasPointerUp = useCallback((e: React.PointerEvent) => {
    if (toolMode !== 'select' && drawStart.current && drawCurrent) {
      const start = drawStart.current;
      const end = drawCurrent;
      const dx = end.x - start.x;
      const dy = end.y - start.y;

      if (toolMode === 'arrow' && (Math.abs(dx) > 5 || Math.abs(dy) > 5)) {
        const newItem: ArrowItemType = {
          id: `arrow_${Date.now()}`,
          type: 'arrow',
          x1: start.x, y1: start.y,
          x2: end.x,   y2: end.y,
          color: ARROW_COLOR,
          zIndex: maxZ(items) + 1,
        };
        onUpdateItems([...items, newItem]);
      }

      if ((toolMode === 'rectangle' || toolMode === 'ellipse') && Math.abs(dx) > 5 && Math.abs(dy) > 5) {
        const newItem: ShapeItemType = {
          id: `shape_${Date.now()}`,
          type: 'shape',
          x: Math.min(start.x, end.x),
          y: Math.min(start.y, end.y),
          width:  Math.abs(dx),
          height: Math.abs(dy),
          shape: toolMode,
          fillColor: SHAPE_DEFAULT_FILL,
          strokeColor: SHAPE_DEFAULT_STROKE,
          zIndex: minZ(items) - 1, // shapes default to background
        };
        onUpdateItems([...items, newItem]);
      }

      drawStart.current = null;
      setDrawCurrent(null);
    } else {
      handlePanEnd();
    }
  }, [toolMode, drawCurrent, items, onUpdateItems, handlePanEnd]);

  // ── Layering ───────────────────────────────────────────────────────────────
  const applyLayer = useCallback((id: string, fn: (items: WhiteboardItem[], id: string) => WhiteboardItem[]) => {
    onUpdateItems(fn(items, id));
    setContextMenu(null);
  }, [items, onUpdateItems]);

  const buildContextMenuItems = useCallback((id: string) => layerMenuItems(
    () => applyLayer(id, bringToFront),
    () => applyLayer(id, bringForward),
    () => applyLayer(id, sendBackward),
    () => applyLayer(id, sendToBack),
    () => { deleteItem(id); setContextMenu(null); },
  ), [applyLayer, deleteItem]);

  const openContextMenu = useCallback((itemId: string, screenX: number, screenY: number) => {
    setContextMenu({ itemId, x: screenX, y: screenY });
  }, []);

  // ── Draw preview helpers ───────────────────────────────────────────────────
  const isDrawing = toolMode !== 'select' && drawStart.current !== null && drawCurrent !== null;
  const previewX = drawStart.current && drawCurrent ? Math.min(drawStart.current.x, drawCurrent.x) : 0;
  const previewY = drawStart.current && drawCurrent ? Math.min(drawStart.current.y, drawCurrent.y) : 0;
  const previewW = drawStart.current && drawCurrent ? Math.abs(drawCurrent.x - drawStart.current.x) : 0;
  const previewH = drawStart.current && drawCurrent ? Math.abs(drawCurrent.y - drawStart.current.y) : 0;

  // ── Dot grid ───────────────────────────────────────────────────────────────
  const dotSpacing = GRID_SIZE * transform.scale;
  const offsetX = ((transform.x % dotSpacing) + dotSpacing) % dotSpacing;
  const offsetY = ((transform.y % dotSpacing) + dotSpacing) % dotSpacing;

  const canvasCursor = toolMode !== 'select'
    ? 'crosshair'
    : isPanning.current ? 'grabbing' : 'default';

  return (
    <div className="flex flex-1 min-h-0 overflow-hidden">
      <WhiteboardSidebar
        onAddSticky={handleAddSticky}
        toolMode={toolMode}
        onSetToolMode={setToolMode}
      />

      {/* Canvas area */}
      <div
        ref={canvasRef}
        className="flex-1 relative overflow-hidden bg-workspace-canvas"
        style={{
          cursor: canvasCursor,
          backgroundImage: `radial-gradient(circle, rgb(203 213 225 / 0.6) 1px, transparent 1px)`,
          backgroundSize: `${dotSpacing}px ${dotSpacing}px`,
          backgroundPosition: `${offsetX}px ${offsetY}px`,
        }}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onPointerLeave={handlePanEnd}
        onWheel={handleWheel}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
      >
        {/* Transformed canvas layer */}
        <div
          style={{
            position: 'absolute',
            top: 0, left: 0,
            width: '100%', height: '100%',
            transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`,
            transformOrigin: '0 0',
            // Disable item pointer events when in draw mode so they don't interfere
            pointerEvents: toolMode !== 'select' ? 'none' : 'auto',
          }}
        >
          {/* Render items sorted by zIndex */}
          {sorted.map(item => {
            if (item.type === 'sticky') return (
              <StickyItem
                key={item.id}
                item={item}
                transform={transform}
                onUpdate={u => updateItem(u)}
                onDelete={() => deleteItem(item.id)}
                onContextMenu={(sx, sy) => openContextMenu(item.id, sx, sy)}
              />
            );
            if (item.type === 'module_ref') return (
              <ModuleRefItem
                key={item.id}
                item={item}
                transform={transform}
                onUpdate={u => updateItem(u)}
                onDelete={() => deleteItem(item.id)}
                onContextMenu={(sx, sy) => openContextMenu(item.id, sx, sy)}
              />
            );
            if (item.type === 'arrow') return (
              <ArrowItem
                key={item.id}
                item={item}
                transform={transform}
                onUpdate={u => updateItem(u)}
                onDelete={() => deleteItem(item.id)}
                onContextMenu={(sx, sy) => openContextMenu(item.id, sx, sy)}
              />
            );
            if (item.type === 'shape') return (
              <ShapeItem
                key={item.id}
                item={item}
                transform={transform}
                onUpdate={u => updateItem(u)}
                onDelete={() => deleteItem(item.id)}
                onContextMenu={(sx, sy) => openContextMenu(item.id, sx, sy)}
                selectedId={selectedShapeId}
                onSelect={setSelectedShapeId}
              />
            );
            return null;
          })}

          {/* Draw preview */}
          {isDrawing && toolMode === 'arrow' && drawStart.current && drawCurrent && (
            <svg
              style={{
                position: 'absolute',
                left: 0, top: 0,
                width: '100%', height: '100%',
                overflow: 'visible',
                pointerEvents: 'none',
              }}
            >
              <line
                x1={drawStart.current.x} y1={drawStart.current.y}
                x2={drawCurrent.x}      y2={drawCurrent.y}
                stroke={ARROW_COLOR}
                strokeWidth={2}
                strokeDasharray="6 3"
                strokeLinecap="round"
              />
            </svg>
          )}

          {isDrawing && (toolMode === 'rectangle' || toolMode === 'ellipse') && (
            <div
              style={{
                position: 'absolute',
                left: previewX, top: previewY,
                width: previewW, height: previewH,
                border: '2px dashed #2471ED',
                borderRadius: toolMode === 'ellipse' ? '50%' : '6px',
                pointerEvents: 'none',
                background: 'rgba(36,113,237,0.05)',
              }}
            />
          )}
        </div>

        {/* Scale indicator */}
        <div className="absolute bottom-4 right-4 text-[9px] font-black uppercase tracking-widest text-workspace-secondary opacity-40 select-none pointer-events-none">
          {Math.round(transform.scale * 100)}%
        </div>

        {/* Empty state */}
        {items.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <p className="text-[11px] font-black uppercase tracking-[0.3em] text-workspace-secondary opacity-20 select-none">
              Drop tasks & notes · add a sticky · draw an arrow
            </p>
          </div>
        )}
      </div>

      {/* Context menu */}
      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          onClose={() => setContextMenu(null)}
          items={buildContextMenuItems(contextMenu.itemId)}
        />
      )}
    </div>
  );
};
