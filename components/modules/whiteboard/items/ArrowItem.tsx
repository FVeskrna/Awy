import React, { useRef, useCallback } from 'react';
import { ArrowItem as ArrowItemType } from '../types';
import { CanvasTransform } from '../hooks/useCanvasTransform';

const PAD = 24; // SVG padding to avoid clipping the arrowhead / handles
const STROKE_COLOR = '#64748b'; // default: slate-500
const STROKE_WIDTH = 2;
const HANDLE_R = 5;

interface Props {
  item: ArrowItemType;
  transform: CanvasTransform;
  onUpdate: (updated: ArrowItemType) => void;
  onDelete: () => void;
  onContextMenu: (screenX: number, screenY: number) => void;
}

type DragMode = 'move-all' | 'move-start' | 'move-end' | null;

export const ArrowItem: React.FC<Props> = ({ item, transform, onUpdate, onDelete, onContextMenu }) => {
  const mode = useRef<DragMode>(null);
  // For move-all we track both endpoint offsets; for endpoint drag we track one point
  const dragData = useRef({ ox1: 0, oy1: 0, ox2: 0, oy2: 0, cx: 0, cy: 0 });

  const color = item.color || STROKE_COLOR;
  const markerId = `arrow-head-${item.id}`;

  // SVG bounding box in canvas space
  const svgLeft = Math.min(item.x1, item.x2) - PAD;
  const svgTop  = Math.min(item.y1, item.y2) - PAD;
  const svgW    = Math.abs(item.x2 - item.x1) + PAD * 2;
  const svgH    = Math.abs(item.y2 - item.y1) + PAD * 2;

  // Coordinates relative to the SVG element
  const lx1 = item.x1 - svgLeft;
  const ly1 = item.y1 - svgTop;
  const lx2 = item.x2 - svgLeft;
  const ly2 = item.y2 - svgTop;

  // Shorten line slightly so the arrowhead marker doesn't overlap the endpoint
  const len = Math.hypot(item.x2 - item.x1, item.y2 - item.y1);
  const shorten = len > 20 ? 10 / len : 0;
  const lx2s = lx1 + (lx2 - lx1) * (1 - shorten);
  const ly2s = ly1 + (ly2 - ly1) * (1 - shorten);

  // Convert a pointer event to canvas coords
  const toCanvas = useCallback((screenX: number, screenY: number) => ({
    x: (screenX - transform.x) / transform.scale,
    y: (screenY - transform.y) / transform.scale,
  }), [transform]);

  const startDrag = useCallback((e: React.PointerEvent, m: DragMode) => {
    e.stopPropagation();
    mode.current = m;
    const c = toCanvas(e.clientX, e.clientY);
    dragData.current = { ox1: item.x1, oy1: item.y1, ox2: item.x2, oy2: item.y2, cx: c.x, cy: c.y };
    (e.currentTarget as SVGElement).setPointerCapture(e.pointerId);
  }, [item, toCanvas]);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (!mode.current) return;
    e.stopPropagation();
    const c = toCanvas(e.clientX, e.clientY);
    const dx = c.x - dragData.current.cx;
    const dy = c.y - dragData.current.cy;

    if (mode.current === 'move-all') {
      onUpdate({ ...item, x1: dragData.current.ox1 + dx, y1: dragData.current.oy1 + dy, x2: dragData.current.ox2 + dx, y2: dragData.current.oy2 + dy });
    } else if (mode.current === 'move-start') {
      onUpdate({ ...item, x1: dragData.current.ox1 + dx, y1: dragData.current.oy1 + dy });
    } else if (mode.current === 'move-end') {
      onUpdate({ ...item, x2: dragData.current.ox2 + dx, y2: dragData.current.oy2 + dy });
    }
  }, [item, onUpdate, toCanvas]);

  const handlePointerUp = useCallback((e: React.PointerEvent) => {
    if (!mode.current) return;
    e.stopPropagation();
    mode.current = null;
  }, []);

  return (
    <svg
      style={{
        position: 'absolute',
        left: svgLeft,
        top: svgTop,
        width: svgW,
        height: svgH,
        overflow: 'visible',
        touchAction: 'none',
      }}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onContextMenu={e => { e.preventDefault(); e.stopPropagation(); onContextMenu(e.clientX, e.clientY); }}
    >
      <defs>
        <marker
          id={markerId}
          markerWidth="8"
          markerHeight="8"
          refX="7"
          refY="3"
          orient="auto"
          markerUnits="strokeWidth"
        >
          <path d="M0,0 L0,6 L8,3 z" fill={color} />
        </marker>
      </defs>

      {/* Invisible fat hit area for dragging the whole arrow */}
      <line
        x1={lx1} y1={ly1} x2={lx2s} y2={ly2s}
        stroke="transparent"
        strokeWidth={20}
        style={{ cursor: 'move' }}
        onPointerDown={e => startDrag(e, 'move-all')}
      />

      {/* Visible arrow line */}
      <line
        x1={lx1} y1={ly1} x2={lx2s} y2={ly2s}
        stroke={color}
        strokeWidth={STROKE_WIDTH}
        markerEnd={`url(#${markerId})`}
        strokeLinecap="round"
        style={{ pointerEvents: 'none' }}
      />

      {/* Start endpoint handle */}
      <circle
        cx={lx1} cy={ly1} r={HANDLE_R}
        fill="white"
        stroke={color}
        strokeWidth={1.5}
        style={{ cursor: 'crosshair' }}
        onPointerDown={e => startDrag(e, 'move-start')}
      />

      {/* End endpoint handle */}
      <circle
        cx={lx2} cy={ly2} r={HANDLE_R}
        fill={color}
        stroke="white"
        strokeWidth={1.5}
        style={{ cursor: 'crosshair' }}
        onPointerDown={e => startDrag(e, 'move-end')}
      />
    </svg>
  );
};
