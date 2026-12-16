import { BrowserWindow, screen } from 'electron';
import { store, type WindowBoundsState } from '../store';
import { composePosition } from './placement';

export type WindowKind = 'compose' | 'settings' | 'login' | 'preview';

export interface WindowSizeConstraints {
  minWidth?: number;
  minHeight?: number;
  maxWidth?: number;
  maxHeight?: number;
}

const centered = new WeakMap<BrowserWindow, boolean>();

function clampSize(value: number, min: number | undefined, max: number | undefined, areaMax: number): number {
  const upper = Math.min(max ?? areaMax, areaMax);
  const lower = Math.min(min ?? 0, upper);
  return Math.round(Math.max(lower, Math.min(value, upper)));
}

export function initialWindowBounds(
  kind: WindowKind,
  defaultWidth: number,
  defaultHeight: number,
  constraints: WindowSizeConstraints = {},
) {
  const saved = store.get('windows')?.[kind];
  const hasSavedPos = typeof saved?.x === 'number' && Number.isFinite(saved.x)
    && typeof saved?.y === 'number' && Number.isFinite(saved.y);
  const savedPos = hasSavedPos ? { x: saved!.x!, y: saved!.y! } : undefined;
  const rawWidth = typeof saved?.width === 'number' && Number.isFinite(saved.width) && saved.width > 0
    ? saved.width
    : defaultWidth;
  const rawHeight = typeof saved?.height === 'number' && Number.isFinite(saved.height) && saved.height > 0
    ? saved.height
    : defaultHeight;

  const display = savedPos
    ? screen.getDisplayMatching({ x: savedPos.x, y: savedPos.y, width: Math.round(rawWidth), height: Math.round(rawHeight) })
    : screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const area = display.workArea;
  const width = clampSize(rawWidth, constraints.minWidth, constraints.maxWidth, area.width);
  const height = clampSize(rawHeight, constraints.minHeight, constraints.maxHeight, area.height);
  const { x, y } = composePosition(area, width, height, savedPos);
  return { x, y, width, height };
}

export function initialWindowPosition(kind: WindowKind, width: number, height: number) {
  const { x, y } = initialWindowBounds(kind, width, height);
  return { x, y };
}

export function trackWindowPosition(win: BrowserWindow, kind: WindowKind) {
  const initialSaved = store.get('windows')?.[kind];
  let movedByUser = typeof initialSaved?.x === 'number' && typeof initialSaved?.y === 'number';
  let resizedByUser = typeof initialSaved?.width === 'number' && typeof initialSaved?.height === 'number';
  let pendingBounds: { x: number; y: number; width: number; height: number } | null = null;
  let resizeTimer: ReturnType<typeof setTimeout> | null = null;

  centered.set(win, !movedByUser);

  const persist = (bounds?: { x: number; y: number; width: number; height: number }) => {
    if (!movedByUser && !resizedByUser) return;
    let rect = bounds;
    if (!rect) {
      if (win.isDestroyed()) return;
      if (typeof (win as any).isMaximized === 'function' && (win as any).isMaximized()) return;
      if (typeof (win as any).isMinimized === 'function' && (win as any).isMinimized()) return;
      rect = win.getBounds();
    }
    const existing = store.get('windows')?.[kind] ?? {};
    const next: WindowBoundsState = { ...existing };
    if (movedByUser) {
      next.x = Math.round(rect.x);
      next.y = Math.round(rect.y);
    }
    if (resizedByUser && rect.width > 0 && rect.height > 0) {
      next.width = Math.round(rect.width);
      next.height = Math.round(rect.height);
    }
    store.set('windows', { ...store.get('windows'), [kind]: next });
  };

  win.on('will-move', () => {
    movedByUser = true;
    centered.set(win, false);
  });

  win.on('will-resize', () => {
    resizedByUser = true;
  });

  win.on('moved', () => {
    if (!movedByUser && !resizedByUser) return;
    if (!win.isDestroyed()) pendingBounds = win.getBounds();
    persist();
  });

  win.on('resize', () => {
    if (win.isDestroyed()) return;
    if (typeof (win as any).isMaximized === 'function' && (win as any).isMaximized()) return;
    if (typeof (win as any).isMinimized === 'function' && (win as any).isMinimized()) return;
    resizedByUser = true;
    pendingBounds = win.getBounds();
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      resizeTimer = null;
      persist(pendingBounds ?? undefined);
    }, 150);
  });

  win.on('resized', () => {
    resizedByUser = true;
    if (resizeTimer) { clearTimeout(resizeTimer); resizeTimer = null; }
    if (!win.isDestroyed()) pendingBounds = win.getBounds();
    persist();
  });

  win.on('close', () => {
    if (resizeTimer) { clearTimeout(resizeTimer); resizeTimer = null; }
    persist();
  });

  win.on('closed', () => {
    if (resizeTimer) {
      clearTimeout(resizeTimer);
      resizeTimer = null;
      if (pendingBounds) persist(pendingBounds);
    }
  });
}

export function shouldCenterWindow(win: BrowserWindow) {
  return centered.get(win) === true;
}
