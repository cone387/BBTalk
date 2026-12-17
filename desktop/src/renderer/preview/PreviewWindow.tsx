/**
 * 独立大图预览窗口组件：支持滚轮缩放、1:1 / 适应窗口、90°旋转 (R)、拖拽平移、多图切换 (←/→)、最大化与 Esc 关闭。
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ImagePreviewPayload } from '../../shared/ipc-types';

const MIN_SCALE = 0.25;
const MAX_SCALE = 5;

export function PreviewWindow() {
  const [title, setTitle] = useState('图片预览');
  const [url, setUrl] = useState('');
  const [scale, setScale] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [totalCount, setTotalCount] = useState(1);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [maximized, setMaximized] = useState(false);

  const objectUrlRef = useRef('');
  const dragStartRef = useRef({ x: 0, y: 0, ox: 0, oy: 0 });

  const applyPayload = useCallback((payload: ImagePreviewPayload | null) => {
    if (!payload) return;
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    const nextUrl = URL.createObjectURL(new Blob([new Uint8Array(payload.bytes)], { type: payload.mimeType || 'image/png' }));
    objectUrlRef.current = nextUrl;
    setUrl(nextUrl);
    setTitle(payload.title || '图片预览');
    setTotalCount(payload.items?.length ?? 1);
    setCurrentIndex(payload.index ?? 0);
    setScale(1);
    setRotation(0);
    setOffset({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    void window.desktop.preview.getImage().then(applyPayload);
    const off = window.desktop.preview.onImageChanged(applyPayload);
    return () => {
      off();
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    };
  }, [applyPayload]);

  const zoomBy = useCallback((delta: number) => {
    setScale(prev => Math.max(MIN_SCALE, Math.min(MAX_SCALE, Math.round((prev + delta) * 100) / 100)));
  }, []);

  const resetView = useCallback(() => {
    setScale(1);
    setRotation(0);
    setOffset({ x: 0, y: 0 });
  }, []);

  const navigateBy = useCallback((delta: number) => {
    if (totalCount <= 1) return;
    const nextIndex = (currentIndex + delta + totalCount) % totalCount;
    void window.desktop.preview.selectImage?.(nextIndex);
  }, [currentIndex, totalCount]);

  const handleToggleMaximize = useCallback(() => {
    void window.desktop.preview.toggleMaximize?.().then(isMax => {
      if (typeof isMax === 'boolean') setMaximized(isMax);
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        void window.desktop.preview.close();
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        zoomBy(0.25);
      } else if (e.key === '-') {
        e.preventDefault();
        zoomBy(-0.25);
      } else if (e.key === '0') {
        e.preventDefault();
        resetView();
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        setRotation(r => (r + 90) % 360);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        navigateBy(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        navigateBy(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [zoomBy, resetView, navigateBy]);

  const canPan = scale > 1 || rotation % 180 !== 0;

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const step = e.deltaY < 0 ? 0.15 : -0.15;
    zoomBy(step);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || !canPan) return;
    e.preventDefault();
    setDragging(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragging) return;
    setOffset({
      x: dragStartRef.current.ox + (e.clientX - dragStartRef.current.x),
      y: dragStartRef.current.oy + (e.clientY - dragStartRef.current.y),
    });
  };

  const handlePointerUp = () => {
    setDragging(false);
  };

  return (
    <div className="preview-root">
      <header className="preview-titlebar" onDoubleClick={handleToggleMaximize}>
        <span className="preview-title" title={title}>{title}</span>
        {totalCount > 1 && (
          <span className="preview-counter">{currentIndex + 1} / {totalCount}</span>
        )}
        <div className="preview-spacer" />
        <button
          type="button"
          className="preview-win-btn"
          onClick={handleToggleMaximize}
          aria-label={maximized ? '还原窗口' : '最大化窗口'}
          title={maximized ? '还原' : '最大化'}
        >
          {maximized ? (
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.3">
              <rect x="2" y="4" width="6.5" height="6.5" rx="1" />
              <path d="M4 4V2.5a1 1 0 011-1h4.5a1 1 0 011 1V7a1 1 0 01-1 1H8.5" />
            </svg>
          ) : (
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.3">
              <rect x="2" y="2" width="8" height="8" rx="1" />
            </svg>
          )}
        </button>
        <button
          type="button"
          className="preview-close-btn"
          onClick={() => { void window.desktop.preview.close(); }}
          aria-label="关闭"
          title="关闭 (Esc)"
        >
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
            <path d="M2 2l8 8M10 2l-8 8" />
          </svg>
        </button>
      </header>

      <main
        className={`preview-stage ${canPan ? 'can-pan' : ''} ${dragging ? 'panning' : ''}`}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={() => {
          if (scale === 1) setScale(2);
          else resetView();
        }}
      >
        {totalCount > 1 && (
          <>
            <button
              type="button"
              className="preview-nav-btn preview-nav-prev"
              aria-label="上一张"
              title="上一张 (←)"
              onClick={(e) => { e.stopPropagation(); navigateBy(-1); }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 18l-6-6 6-6" />
              </svg>
            </button>
            <button
              type="button"
              className="preview-nav-btn preview-nav-next"
              aria-label="下一张"
              title="下一张 (→)"
              onClick={(e) => { e.stopPropagation(); navigateBy(1); }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 18l6-6-6-6" />
              </svg>
            </button>
          </>
        )}

        {url ? (
          <img
            src={url}
            alt={title}
            draggable={false}
            className="preview-img"
            style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale}) rotate(${rotation}deg)` }}
          />
        ) : (
          <div className="preview-loading">加载图片中…</div>
        )}
      </main>

      <footer className="preview-toolbar">
        <button type="button" className="preview-tool-btn icon-only" onClick={() => zoomBy(-0.25)} title="缩小 (-)" aria-label="缩小">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M5 12h14" />
          </svg>
        </button>
        <span className="preview-zoom-label">{Math.round(scale * 100)}%</span>
        <button type="button" className="preview-tool-btn icon-only" onClick={() => zoomBy(0.25)} title="放大 (+)" aria-label="放大">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
        <div className="preview-tool-divider" />
        <button type="button" className="preview-tool-btn" onClick={resetView} title="重置视图 (0)">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M8 3H5a2 2 0 00-2 2v3m18 0V5a2 2 0 00-2-2h-3m0 18h3a2 2 0 002-2v-3M3 16v3a2 2 0 002 2h3" />
          </svg>
          <span>适应窗口</span>
        </button>
        <button type="button" className="preview-tool-btn" onClick={() => setRotation(r => (r + 90) % 360)} title="顺时针旋转 90° (R)">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 2v6h-6" />
            <path d="M21 13a9 9 0 11-3-7.7L21 8" />
          </svg>
          <span>旋转</span>
        </button>
      </footer>
    </div>
  );
}
