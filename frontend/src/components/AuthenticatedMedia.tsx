import { getPublicSetting } from '../config';
import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { apiClient } from '../services/api/apiClient';

function attachmentPath(src: string): string | null {
  try {
    const url = new URL(src, window.location.origin);
    const base = new URL(getPublicSetting('VITE_API_BASE_URL') || window.location.origin);
    return url.origin === base.origin && url.pathname.startsWith('/api/v1/attachments/') ? url.pathname + url.search : null;
  } catch { return null; }
}

export function AttachmentVideo({ src, ...props }: ComponentProps<'video'> & { src: string }) {
  const path = attachmentPath(src);
  const [blobUrl, setBlobUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const resource = useRef('');
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; if (resource.current) URL.revokeObjectURL(resource.current); }; }, []);
  const load = async () => {
    if (!path) return;
    setBusy(true); setError('');
    try {
      const blob = await apiClient.download(path);
      if (!mounted.current) return;
      resource.current = URL.createObjectURL(blob); setBlobUrl(resource.current);
    } catch (e) { if (mounted.current) setError(e instanceof Error ? e.message : '加载失败'); }
    finally { if (mounted.current) setBusy(false); }
  };
  if (path && !blobUrl) return <div
    className="flex flex-col items-start gap-2 rounded-xl border px-4 py-3"
    style={{ background: 'var(--color-subtle)', borderColor: 'var(--color-line)' }}
  >
    <button
      type="button"
      className="inline-flex min-h-11 items-center gap-2 text-sm font-medium theme-primary-text hover:underline disabled:opacity-60"
      disabled={busy}
      onClick={load}
    >
      <svg aria-hidden="true" className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="currentColor">
        <path d="M8 5.14v14l11-7-11-7z" />
      </svg>
      {busy ? '正在加载视频…' : error ? '加载失败，重试视频' : '加载视频'}
    </button>
    {error && <p role="alert" className="text-sm" style={{ color: 'var(--color-danger-text)' }}>{error}</p>}
  </div>;
  return <video {...props} src={blobUrl || src} />;
}

export function AttachmentDownload({ href = '', children, ...props }: ComponentProps<'a'>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return <span>
    <a {...props} href={href} aria-busy={busy} onClick={async event => {
      const path = attachmentPath(href);
      if (!path) return;
      event.preventDefault(); if (busy) return;
      setBusy(true); setError('');
      try {
        const blob = await apiClient.download(path);
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a'); link.href = url; link.download = typeof props.download === 'string' ? props.download : '附件';
        document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 60_000);
      } catch (e) { setError(e instanceof Error ? e.message : '下载失败，请重试'); }
      finally { setBusy(false); }
    }}>{busy ? '正在下载…' : children}</a>
    {error && <span role="alert" className="block text-sm text-red-700">{error}</span>}
  </span>;
}
