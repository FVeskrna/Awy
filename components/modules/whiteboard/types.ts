export type StickyColor = 'yellow' | 'orange' | 'pink' | 'red' | 'blue' | 'teal' | 'green' | 'purple';

export interface StickyItem {
  id: string;
  type: 'sticky';
  x: number;
  y: number;
  color: StickyColor;
  content: string;
  width?: number;
  height?: number;
  zIndex: number;
}

export interface ModuleRefItem {
  id: string;
  type: 'module_ref';
  x: number;
  y: number;
  moduleId: 'tasks' | 'notes';
  refId: string;
  color?: StickyColor;
  zIndex: number;
}

export interface ArrowItem {
  id: string;
  type: 'arrow';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  fromId?: string; // reserved for future anchor support — not implemented
  toId?: string;   // reserved for future anchor support — not implemented
  color?: string;
  zIndex: number;
}

export interface ShapeItem {
  id: string;
  type: 'shape';
  x: number;
  y: number;
  width: number;
  height: number;
  shape: 'rectangle' | 'ellipse';
  fillColor?: string;
  strokeColor?: string;
  zIndex: number;
}

export type WhiteboardItem = StickyItem | ModuleRefItem | ArrowItem | ShapeItem;

export interface Whiteboard {
  id: string;
  name: string;
  createdAt: string;
  items: WhiteboardItem[];
}

export type ToolMode = 'select' | 'arrow' | 'rectangle' | 'ellipse';
