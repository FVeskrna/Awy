import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * A minimal bottom sheet: dimmed backdrop, panel that slides up from the bottom edge, closes on
 * backdrop tap, Escape, or a downward swipe on the grab handle. Keeps focus inside while open and
 * returns it afterwards.
 *
 * Replaces vaul, which loops forever ("Maximum update depth exceeded") under React 19 and is no
 * longer maintained.
 */
interface BottomSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Accessible name; also rendered by `header` if you pass one. */
  label: string;
  /** Element to focus when the sheet opens; defaults to the first focusable element. */
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  /** Extra classes for the panel (e.g. a fixed height). */
  className?: string;
  children: React.ReactNode;
}

const EXIT_MS = 240;
const DISMISS_DISTANCE = 110;
const FOCUSABLE = 'a[href], button:not([disabled]), textarea, input:not([type="hidden"]), select, [tabindex]:not([tabindex="-1"])';

export const BottomSheet: React.FC<BottomSheetProps> = ({ open, onOpenChange, label, initialFocusRef, className = '', children }) => {
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const dragStart = useRef<{ y: number; t: number } | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const labelId = useId();

  // Mount, then flip `shown` on the next frame so the slide-in transition runs; reverse on close.
  useEffect(() => {
    if (open) {
      returnFocus.current = document.activeElement as HTMLElement | null;
      setMounted(true);
      setDragY(0);
      const raf = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
      return () => cancelAnimationFrame(raf);
    }
    setShown(false);
    const t = setTimeout(() => {
      setMounted(false);
      returnFocus.current?.focus?.();
    }, EXIT_MS);
    return () => clearTimeout(t);
  }, [open]);

  // Initial focus once the panel is on screen.
  useEffect(() => {
    if (!shown) return;
    const target = initialFocusRef?.current ?? panelRef.current?.querySelector<HTMLElement>(FOCUSABLE);
    target?.focus({ preventScroll: true });
  }, [shown, initialFocusRef]);

  // Escape closes; Tab stays inside the sheet.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onOpenChange(false);
        return;
      }
      if (e.key !== 'Tab' || !panelRef.current) return;
      const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(el => el.offsetParent !== null);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [open, onOpenChange]);

  const onPointerDown = (e: React.PointerEvent) => {
    dragStart.current = { y: e.clientY, t: performance.now() };
    setDragging(true);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragStart.current) return;
    setDragY(Math.max(0, e.clientY - dragStart.current.y));
  };
  const onPointerUp = (e: React.PointerEvent) => {
    if (!dragStart.current) return;
    const dy = e.clientY - dragStart.current.y;
    const velocity = dy / Math.max(1, performance.now() - dragStart.current.t); // px per ms
    dragStart.current = null;
    setDragging(false);
    if (dy > DISMISS_DISTANCE || velocity > 0.6) onOpenChange(false);
    else setDragY(0);
  };

  if (!mounted) return null;

  const transform = shown ? `translateY(${dragY}px)` : 'translateY(100%)';

  return createPortal(
    <>
      <div
        aria-hidden="true"
        onClick={() => onOpenChange(false)}
        className="fixed inset-0 z-[70] bg-[#191E23]/40 transition-opacity motion-reduce:transition-none"
        style={{ opacity: shown ? 1 : 0, transitionDuration: `${EXIT_MS}ms` }}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelId}
        className={`fixed bottom-0 left-0 right-0 z-[70] bg-white rounded-t-3xl outline-none max-h-[92dvh] flex flex-col shadow-2xl motion-reduce:transition-none ${className}`}
        style={{
          transform,
          transition: dragging ? 'none' : `transform ${EXIT_MS}ms cubic-bezier(0.32, 0.72, 0, 1)`,
        }}
      >
        <span id={labelId} className="sr-only">{label}</span>
        <div
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          className="shrink-0 pt-2.5 pb-1 flex justify-center cursor-grab"
          style={{ touchAction: 'none' }}
          aria-hidden="true"
        >
          <span className="w-10 h-[5px] rounded-full bg-workspace-border" />
        </div>
        {children}
      </div>
    </>,
    document.body
  );
};
