/**
 * Compose 编辑窗口组件。
 * Integrates: tag parsing & autocomplete, removable tag pills, file uploads (button/drag/paste),
 * file previews, configurable submit shortcut, theme sync, and enriched publish payload (always private).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { parseTags, parseAndClean } from './tagParser';
import { AttachmentPreview } from './AttachmentPreview';
import { getCaretCoordinates } from './caretCoordinates';
import { applyTheme } from '../shared/theme';
import type { UploadItem, AuthState, DesktopPreferences, UpdateState, SubmissionSnapshot } from '../../shared/ipc-types';
import logoUrl from '../../../resources/icon.png';

interface TagQuery {
  start: number;
  end: number;
  query: string;
}

function detectTagQuery(text: string, cursor: number): TagQuery | null {
  if (cursor < 1 || cursor > text.length) return null;
  const before = text.slice(0, cursor);
  const match = /#([^\s#]*)$/.exec(before);
  if (!match) return null;
  const hashIndex = before.lastIndexOf('#');
  const prefix = before.slice(0, hashIndex);
  // Ignore markdown headings (##) and URL fragments (https://...#anchor)
  if (prefix.endsWith('#') || /https?:\/\/\S*$/i.test(prefix)) return null;
  return { start: hashIndex, end: cursor, query: match[1] };
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function removeTagFromText(text: string, tag: string): string {
  const escaped = escapeRegExp(tag);
  const pattern = new RegExp(`(^|[\\s\\n])#${escaped}(?=[\\s\\n]|$)`, 'g');
  return text.replace(pattern, '$1').replace(/[ \t]{2,}/g, ' ').replace(/^\s+/, '');
}

export function ComposeWindow() {
  // Core state
  const [snapshot, setSnapshot] = useState<SubmissionSnapshot | null>(null);
  const snapshotRef = useRef<SubmissionSnapshot | null>(null);
  const operationRef = useRef(false);
  const refreshId = useRef(0);
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [justPublished, setJustPublished] = useState(false);
  const [toast, setToast] = useState<{ kind: 'success' | 'error' | 'info'; text: string; action?: { label: string; onClick: () => void } } | null>(null);
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null);
  const [windowFocused, setWindowFocused] = useState(true);

  // Preferences
  const [submitShortcut, setSubmitShortcut] = useState<'enter' | 'mod+enter'>('enter');
  const [autoHideAfterPublish, setAutoHideAfterPublish] = useState(false);
  const [notifyOnPublish, setNotifyOnPublish] = useState(false);

  // Upload / tags state
  const [uploadedFiles, setUploadedFiles] = useState<UploadItem[]>([]);
  const [staging, setStaging] = useState(false);
  const isUploading = staging || uploadedFiles.some(item => item.status !== 'uploaded');
  const stagingTasks = useRef(new Set<Promise<void>>());
  const contentRef = useRef(content);
  contentRef.current = content;
  const [authState, setAuthState] = useState<AuthState | null>(null);
  const [pinned, setPinned] = useState(false);
  const [tags, setTags] = useState<string[]>([]);
  const [knownTags, setKnownTags] = useState<string[]>([]);
  const [tagQuery, setTagQuery] = useState<TagQuery | null>(null);
  const [suggestIndex, setSuggestIndex] = useState(0);
  const [tagMenuPos, setTagMenuPos] = useState<{ left: number; top?: number; bottom?: number } | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [updateState, setUpdateState] = useState<UpdateState | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | null>(null);
  const publishedTimerRef = useRef<number | null>(null);
  const isComposingRef = useRef(false);
  const mountedRef = useRef(false);

  const isMac = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform || '');

  const applyPreferences = useCallback((prefs: DesktopPreferences) => {
    setSubmitShortcut(prefs.submitShortcut === 'mod+enter' ? 'mod+enter' : 'enter');
    setAutoHideAfterPublish(Boolean(prefs.autoHideAfterPublish));
    setNotifyOnPublish(Boolean(prefs.notifyOnPublish));
    applyTheme(prefs.theme);
  }, []);

  const focusInputAtEnd = useCallback(() => {
    const textarea = textareaRef.current;
    if (!textarea || textarea.disabled) return;
    textarea.focus({ preventScroll: true });
    const end = (textarea.value ?? '').length;
    if (typeof textarea.setSelectionRange === 'function') {
      textarea.setSelectionRange(end, end);
    }
    textarea.scrollTop = textarea.scrollHeight;
  }, []);

  useEffect(() => {
    const focusInput = () => {
      setWindowFocused(true);
      focusInputAtEnd();
    };
    const handleBlur = () => setWindowFocused(false);
    focusInput();
    const unsubscribe = window.desktop.compose.onFocusRequested(focusInput);
    window.addEventListener('focus', focusInput);
    window.addEventListener('blur', handleBlur);
    return () => {
      unsubscribe();
      window.removeEventListener('focus', focusInput);
      window.removeEventListener('blur', handleBlur);
    };
  }, [focusInputAtEnd]);

  // Load and subscribe to desktop preferences
  useEffect(() => {
    let active = true;
    void window.desktop.settings?.getPreferences?.().then(prefs => {
      if (active && prefs) applyPreferences(prefs);
    }).catch(() => {});
    const unsub = window.desktop.settings?.onPreferencesChanged?.(prefs => {
      if (active && prefs) applyPreferences(prefs);
    });
    return () => { active = false; unsub?.(); };
  }, [applyPreferences]);

  // Subscribe to update readiness for quick restart bar
  useEffect(() => {
    let active = true;
    void window.desktop.updates?.getState?.().then(u => {
      if (active && u) setUpdateState(u);
    }).catch(() => {});
    const unsub = window.desktop.updates?.onChanged?.(u => {
      if (active && u) setUpdateState(u);
    });
    return () => { active = false; unsub?.(); };
  }, []);

  // Refresh session and pending receipt when the window returns to the foreground.
  useEffect(() => {
    let disposed = false;
    const refresh = async () => {
      const id = ++refreshId.current;
      try {
        const next = await window.desktop.compose.submissionSnapshot();
        if (disposed || id !== refreshId.current) return;
        if (next?.session.scope !== snapshotRef.current?.session.scope) {
          const draft = next ? await window.desktop.compose.getDraft(next.session) : '';
          if (disposed || id !== refreshId.current) return;
          setContent(draft); contentRef.current = draft; setUploadedFiles([]); setTags([]);
          window.setTimeout(() => {
            const textarea = textareaRef.current;
            if (!textarea || textarea.disabled) return;
            textarea.focus({ preventScroll: true });
            const end = draft.length;
            if (typeof textarea.setSelectionRange === 'function') {
              textarea.setSelectionRange(end, end);
            }
            textarea.scrollTop = textarea.scrollHeight;
          }, 0);
        }
        snapshotRef.current = next; setSnapshot(next); setLoggedIn(Boolean(next)); mountedRef.current = true;
        if (next) {
          setUploadedFiles(await window.desktop.compose.listUploads(next.session));
          void window.desktop.compose.listTags?.().then(list => {
            if (!disposed && Array.isArray(list)) setKnownTags(list);
          }).catch(() => {});
        }
        if (next?.intent?.state === 'pending' && !operationRef.current) {
          try {
            const intent = await window.desktop.compose.recoverSubmission(next.session, false);
            if (!disposed && id === refreshId.current) {
              const updated = { ...next, intent };
              snapshotRef.current = updated; setSnapshot(updated);
            }
          } catch { /* Keep the original pending receipt and explicit retry controls. */ }
        }
      } catch (error) {
        if (!disposed && id === refreshId.current) {
          setLoggedIn(false);
          setToast({ kind: 'error', text: error instanceof Error ? error.message : '无法读取提交状态' });
        }
      }
    };
    void refresh();
    void window.desktop.auth.getState().then(setAuthState);
    void window.desktop.compose.getPinned().then(setPinned);
    const unsubscribe = window.desktop.auth.onStateChanged(state => {
      setAuthState(state);
      if (state.status === 'authenticated' || state.status === 'signed-out' || state.status === 'expired') void refresh();
    });
    const uploadsChanged = window.desktop.compose.onUploadsChanged(scope => {
      const current = snapshotRef.current;
      if (current?.session.scope === scope) void window.desktop.compose.listUploads(current.session).then(items => {
        if (!disposed && snapshotRef.current?.session.scope === scope) setUploadedFiles(items);
      }).catch(() => {});
    });
    const beforeClose = window.desktop.compose.onBeforeClose(async () => {
      await Promise.all(stagingTasks.current);
      const current = snapshotRef.current;
      if (current) await window.desktop.compose.saveDraft(contentRef.current, current.session);
    });
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    return () => { disposed = true; unsubscribe(); uploadsChanged(); beforeClose(); window.removeEventListener('focus', refresh); window.removeEventListener('online', refresh); };
  }, []);

  useEffect(() => {
    if (!snapshot || !mountedRef.current || submitting) return;
    const timer = window.setTimeout(() => {
      window.desktop.compose.saveDraft(content, snapshot.session).catch(error => {
        setToast({ kind: 'error', text: error instanceof Error ? error.message : '草稿保存失败' });
      });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [content, snapshot?.session.scope, snapshot?.session.generation, submitting]);

  const tagSuggestions = useMemo(() => {
    if (!tagQuery || !knownTags.length) return [];
    const q = tagQuery.query.toLowerCase();
    return knownTags
      .filter(name => !tags.includes(name) && (!q || name.toLowerCase().includes(q)))
      .slice(0, 8);
  }, [tagQuery, knownTags, tags]);

  useEffect(() => {
    setSuggestIndex(0);
  }, [tagQuery?.query]);

  // Position the vertical tag popover right at the `#` caret location, clamped inside the window
  useEffect(() => {
    if (!tagQuery || tagSuggestions.length === 0) {
      setTagMenuPos(null);
      return;
    }
    const root = rootRef.current;
    const textarea = textareaRef.current;
    if (!root || !textarea || typeof root.getBoundingClientRect !== 'function' || typeof textarea.getBoundingClientRect !== 'function') {
      setTagMenuPos({ left: 16, top: 64 });
      return;
    }
    const rootRect = root.getBoundingClientRect();
    const taRect = textarea.getBoundingClientRect();
    const caret = getCaretCoordinates(textarea, tagQuery.start);
    const menuWidth = 176;
    const estimatedHeight = Math.min(184, tagSuggestions.length * 30 + 30);

    const rawLeft = (taRect.left - rootRect.left) + caret.left;
    const clampedLeft = Math.max(10, Math.min(rawLeft, Math.max(10, rootRect.width - menuWidth - 10)));
    const anchorTop = (taRect.top - rootRect.top) + caret.top;
    const belowTop = anchorTop + caret.lineHeight + 4;
    const spaceBelow = rootRect.height - 44 - belowTop;

    if (spaceBelow >= estimatedHeight || spaceBelow >= anchorTop - 38) {
      setTagMenuPos({ left: clampedLeft, top: Math.max(38, belowTop) });
    } else {
      setTagMenuPos({ left: clampedLeft, bottom: Math.max(44, rootRect.height - anchorTop + 4) });
    }
  }, [tagQuery, tagSuggestions.length, content]);

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (previewImage) setPreviewImage(null);
        else if (tagQuery && tagSuggestions.length > 0) setTagQuery(null);
        else window.desktop.compose.hide();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  });

  // Tag parsing on content change (skip during IME composition)
  useEffect(() => {
    if (isComposingRef.current) return;
    setTags(parseTags(content));
  }, [content]);

  const handleOpenWeb = useCallback(() => {
    void window.desktop.compose.getApiUrl().then(url => {
      try {
        const target = new URL(url || 'https://bbtalk.space');
        target.searchParams.set('lock', '1');
        void window.desktop.shell?.openExternal?.(target.toString());
      } catch {
        void window.desktop.shell?.openExternal?.(url || 'https://bbtalk.space/?lock=1');
      }
    });
  }, []);

  useEffect(() => () => {
    if (toastTimerRef.current != null) window.clearTimeout(toastTimerRef.current);
    if (publishedTimerRef.current != null) window.clearTimeout(publishedTimerRef.current);
  }, []);

  // Toast helper
  const showToastMsg = (kind: 'success' | 'error' | 'info', text: string, action?: { label: string; onClick: () => void }) => {
    if (toastTimerRef.current != null) window.clearTimeout(toastTimerRef.current);
    setToast({ kind, text, action });
    toastTimerRef.current = window.setTimeout(() => setToast(null), action ? 3500 : 2500);
  };

  // Tag button — insert # at cursor
  const handleTagButtonClick = () => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart;
    const text = content;
    const charBefore = start > 0 ? text[start - 1] : ' ';
    const prefix = charBefore !== ' ' && charBefore !== '\n' && start > 0 ? ' #' : '#';
    const newContent = text.substring(0, start) + prefix + text.substring(textarea.selectionEnd);
    setContent(newContent);
    const newPos = start + prefix.length;
    setTagQuery(detectTagQuery(newContent, newPos));
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(newPos, newPos);
    }, 0);
  };

  const handleRemoveTag = (tagName: string) => {
    const next = removeTagFromText(contentRef.current, tagName);
    contentRef.current = next;
    setContent(next);
    textareaRef.current?.focus();
  };

  const applyTagSuggestion = useCallback((tagName: string) => {
    if (!tagQuery) return;
    const before = content.slice(0, tagQuery.start);
    const after = content.slice(tagQuery.end);
    const needsLeadingSpace = before.length > 0 && !/[\s\n]$/.test(before);
    const insert = `${needsLeadingSpace ? ' ' : ''}#${tagName} `;
    const next = before + insert + after.replace(/^\s+/, '');
    contentRef.current = next;
    setContent(next);
    setTagQuery(null);
    const nextPos = before.length + insert.length;
    setTimeout(() => {
      const textarea = textareaRef.current;
      if (textarea) {
        textarea.focus();
        textarea.setSelectionRange(nextPos, nextPos);
      }
    }, 0);
  }, [content, tagQuery]);

  // File upload helper
  const handleUploadFiles = (files: File[]) => {
    const session = snapshotRef.current?.session;
    if (!session || operationRef.current || !files.length) return;
    setStaging(true);
    const task = (async () => {
      for (const file of files) {
        try {
          await window.desktop.compose.stageUpload(session, {
            name: file.name || 'screenshot.png', mimeType: file.type,
            bytes: new Uint8Array(await file.arrayBuffer()),
          });
        } catch (error) { showToastMsg('error', error instanceof Error ? error.message : '附件保存失败'); }
      }
    })();
    stagingTasks.current.add(task);
    void task.finally(() => { stagingTasks.current.delete(task); setStaging(stagingTasks.current.size > 0); });
  };

  const handleImageClick = () => { imageInputRef.current?.click(); };
  const handleAttachClick = () => { fileInputRef.current?.click(); };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    handleUploadFiles(Array.from(fileList));
    e.target.value = '';
  };

  // Drag-and-drop
  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault(); e.stopPropagation();
    if (e.dataTransfer.types.includes('Files')) setIsDragOver(true);
  };
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault(); e.stopPropagation();
    if (e.dataTransfer.types.includes('Files')) e.dataTransfer.dropEffect = 'copy';
  };
  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault(); e.stopPropagation();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const { clientX, clientY } = e;
    if (clientX <= rect.left || clientX >= rect.right || clientY <= rect.top || clientY >= rect.bottom) {
      setIsDragOver(false);
    }
  };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault(); e.stopPropagation();
    setIsDragOver(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) handleUploadFiles(files);
  };

  // Clipboard paste (supports multiple images & files)
  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const files: File[] = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.kind === 'file' || item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) files.push(file);
      }
    }
    if (files.length > 0) {
      e.preventDefault();
      showToastMsg('info', files.length > 1 ? `正在上传 ${files.length} 个剪贴板文件…` : '正在上传剪贴板图片…');
      handleUploadFiles(files);
    }
  };

  const handleRemoveFile = (uid: string) => {
    if (snapshot) void window.desktop.compose.removeUpload(snapshot.session, uid).catch(error => showToastMsg('error', error.message));
  };

  const recover = async (retry: boolean) => {
    if (!snapshot || operationRef.current) return;
    operationRef.current = true; setSubmitting(true);
    try {
      await window.desktop.compose.saveDraft(content, snapshot.session);
      const intent = await window.desktop.compose.recoverSubmission(snapshot.session, retry);
      const updated = { ...snapshot, intent };
      snapshotRef.current = updated; setSnapshot(updated);
      showToastMsg('info', intent.deleted ? '原提交已删除，不会重新创建。' : '原提交已确认，当前输入仍保留。');
    } catch (error) { showToastMsg('error', error instanceof Error ? error.message : '核对失败，原提交已保留'); }
    finally { operationRef.current = false; setSubmitting(false); }
  };

  const publish = useCallback(async () => {
    if (!content.trim() || operationRef.current || isUploading) return;
    if (!loggedIn || !snapshot) { window.desktop.login.show(); return; }
    operationRef.current = true; setSubmitting(true); setTagQuery(null);
    try {
      const { tags: parsedTags, cleanedContent } = parseAndClean(content, { includeTrailing: true });
      const finalContent = cleanedContent || content.trim();
      const intent = await window.desktop.compose.publishSubmission(snapshot.session, {
        content: finalContent, tags: parsedTags,
        attachments: uploadedFiles.filter(f => f.uid).map(f => ({ uid: f.uid! })),
        visibility: 'private',
        context: { source: { client: 'Desktop', platform: navigator.platform } },
      });
      const updated = { ...snapshot, intent };
      if (intent.deleted) {
        snapshotRef.current = updated; setSnapshot(updated);
        showToastMsg('info', '原提交已删除，不会重新创建。当前输入仍保留。');
        return;
      }
      try {
        await window.desktop.compose.clearDraft(snapshot.session);
        await window.desktop.compose.clearUploads(snapshot.session);
        await window.desktop.compose.forgetSubmission(snapshot.session, intent.key);
      } catch {
        snapshotRef.current = updated; setSnapshot(updated);
        showToastMsg('error', '发布成功，但本地清理失败，请核对原提交。');
        return;
      }
      snapshotRef.current = { ...snapshot, intent: undefined };
      setSnapshot(snapshotRef.current);
      if (notifyOnPublish) {
        void window.desktop.compose.notifyPublish?.(finalContent.slice(0, 60));
      }
      if (publishedTimerRef.current != null) window.clearTimeout(publishedTimerRef.current);
      setJustPublished(true);
      publishedTimerRef.current = window.setTimeout(() => setJustPublished(false), 3500);
      setContent(''); contentRef.current = ''; setUploadedFiles([]); setTags([]);
      if (autoHideAfterPublish) {
        window.setTimeout(() => { void window.desktop.compose.hide(); }, 450);
      } else {
        setTimeout(() => textareaRef.current?.focus(), 100);
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : '发布失败，内容已保留';
      showToastMsg('error', msg);
      void window.desktop.settings?.addLog?.('error', `发布失败：${msg}`);
      try {
        const next = await window.desktop.compose.submissionSnapshot();
        if (next?.session.scope === snapshot.session.scope && next.session.generation === snapshot.session.generation) {
          snapshotRef.current = next; setSnapshot(next);
        }
      } catch { /* Leave input untouched if persistence cannot be read. */ }
    } finally { operationRef.current = false; setSubmitting(false); }
  }, [content, loggedIn, snapshot, uploadedFiles, isUploading, notifyOnPublish, autoHideAfterPublish]);

  // Textarea keydown: tag autocomplete navigation + configurable publish shortcut
  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (tagQuery && tagSuggestions.length > 0 && !isComposingRef.current && !e.nativeEvent.isComposing) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSuggestIndex(i => (i + 1) % tagSuggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSuggestIndex(i => (i - 1 + tagSuggestions.length) % tagSuggestions.length);
        return;
      }
      if (e.key === 'Tab' || e.key === 'Enter') {
        e.preventDefault();
        applyTagSuggestion(tagSuggestions[suggestIndex] || tagSuggestions[0]);
        return;
      }
    }

    if (e.key === 'Enter' && !isComposingRef.current && !e.nativeEvent.isComposing && e.keyCode !== 229) {
      const isModEnter = e.ctrlKey || e.metaKey;
      const shouldPublish = submitShortcut === 'mod+enter' ? isModEnter : (!e.shiftKey && !isModEnter);
      if (shouldPublish) {
        e.preventDefault();
        void publish();
      }
    }
  };

  // Loading state
  if (loggedIn === null) {
    return (
      <div className="compose-root">
        <div className="compose-loading">加载中…</div>
      </div>
    );
  }

  const shortcutHint = submitShortcut === 'mod+enter' ? (isMac ? '⌘⏎' : 'Ctrl+⏎') : '⏎';
  const publishDisabled = !content.trim() || submitting || isUploading;
  const needsCaptionHint = !content.trim() && uploadedFiles.length > 0 && !isUploading;
  const publishTitle = needsCaptionHint
    ? '请补充一点文字说明后再发布'
    : `发布 (${shortcutHint})`;

  return (
    <div
      ref={rootRef}
      className={`compose-root ${windowFocused ? 'focused' : ''}`}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <header className="compose-titlebar">
        <img className="titlebar-logo" src={logoUrl} alt="" width="16" height="16" draggable={false} />
        <span className="titlebar-brand">BBTalk</span>
        <div className="titlebar-spacer" />
        {authState?.status === 'offline' && (
          <button
            type="button"
            className="titlebar-btn titlebar-pill titlebar-pill-warn"
            title="当前离线，草稿已保留，点击重新连接"
            onClick={() => { void window.desktop.auth.restore(); }}
          >
            <span className="titlebar-status-dot warn" aria-hidden="true" />
            <span>离线重连</span>
          </button>
        )}
        {(authState?.status === 'expired' || authState?.status === 'signed-out') && (
          <button
            type="button"
            className="titlebar-btn titlebar-pill titlebar-pill-warn"
            title="点击登录"
            onClick={() => window.desktop.login.show()}
          >
            <span className="titlebar-status-dot warn" aria-hidden="true" />
            <span>{authState.status === 'expired' ? '登录已过期' : '未登录'}</span>
          </button>
        )}
        {updateState?.status === 'downloaded' && (
          <button
            type="button"
            className="titlebar-btn titlebar-pill titlebar-pill-accent"
            title={updateState.version ? `新版本 v${updateState.version} 已下载就绪，点击重启更新` : '新版本已下载就绪，点击重启更新'}
            onClick={() => { void window.desktop.updates?.install?.(); }}
          >
            <span className="titlebar-status-dot accent" aria-hidden="true" />
            <span>重启更新</span>
          </button>
        )}
        <button className="titlebar-btn pin-btn" aria-label="固定置顶" aria-pressed={pinned} title={pinned ? '取消置顶' : '固定置顶'} onClick={() => {
          void window.desktop.compose.setPinned(!pinned).then(() => setPinned(!pinned));
        }}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill={pinned ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 17v5M9 10.76a2 2 0 01-1.11 1.79l-1.78.9A2 2 0 005 15.24V16h14v-.76a2 2 0 00-1.11-1.79l-1.78-.9A2 2 0 0115 10.76V6a1 1 0 011-1h1V3H7v2h1a1 1 0 011 1z" />
          </svg>
          <span>{pinned ? '已置顶' : '置顶'}</span>
        </button>
        <button
          type="button"
          className={`titlebar-btn web-btn ${justPublished ? 'just-published' : ''}`}
          onClick={handleOpenWeb}
          title={justPublished ? '已发布，点击在 Web 端查看' : '在 Web 端查看记录'}
          aria-label="在 Web 端查看记录"
        >
          {justPublished ? (
            <>
              <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 8.5l3.5 3.5 6.5-7" />
              </svg>
              <span>已发布 · 查看</span>
            </>
          ) : (
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18" />
            </svg>
          )}
        </button>
        <button className="titlebar-btn" onClick={() => window.desktop.settings.show()} title="设置" aria-label="设置">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 01-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09a1.65 1.65 0 00-1-1.51 1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09a1.65 1.65 0 001.51-1 1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />
          </svg>
        </button>
        <button className="close-btn" onClick={() => window.desktop.compose.hide()} aria-label="关闭" title="关闭 (Esc)">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
            <path d="M2 2l8 8M10 2l-8 8" />
          </svg>
        </button>
      </header>

      <main className="compose-body">
        <textarea
          autoFocus
          disabled={submitting}
          ref={textareaRef}
          className="compose-textarea"
          value={content}
          onChange={(e) => {
            const value = e.target.value;
            contentRef.current = value;
            setContent(value);
            if (!isComposingRef.current) {
              setTagQuery(detectTagQuery(value, e.target.selectionStart ?? value.length));
            }
          }}
          onKeyDown={handleTextareaKeyDown}
          onPaste={handlePaste}
          onBlur={() => { window.setTimeout(() => setTagQuery(null), 120); }}
          onCompositionStart={() => { isComposingRef.current = true; }}
          onCompositionEnd={(e) => {
            isComposingRef.current = false;
            const target = e.target as HTMLTextAreaElement;
            setContent(target.value);
            setTagQuery(detectTagQuery(target.value, target.selectionStart ?? target.value.length));
          }}
          placeholder="你要BB什么？"
          spellCheck={false}
          rows={3}
        />
      </main>

      {tagQuery && tagSuggestions.length > 0 && tagMenuPos && (
        <div
          className="tag-suggest-popover"
          role="listbox"
          aria-label="标签补全"
          style={{
            left: tagMenuPos.left,
            ...(tagMenuPos.top !== undefined ? { top: tagMenuPos.top } : {}),
            ...(tagMenuPos.bottom !== undefined ? { bottom: tagMenuPos.bottom } : {}),
          }}
        >
          <div className="tag-suggest-list">
            {tagSuggestions.map((name, idx) => (
              <button
                key={name}
                type="button"
                role="option"
                aria-selected={idx === suggestIndex}
                className={`tag-suggest-item ${idx === suggestIndex ? 'active' : ''}`}
                onMouseEnter={() => setSuggestIndex(idx)}
                onMouseDown={(e) => { e.preventDefault(); applyTagSuggestion(name); }}
              >
                <span className="tag-suggest-hash" aria-hidden="true">#</span>
                <span className="tag-suggest-name">{name}</span>
              </button>
            ))}
          </div>
          <div className="tag-suggest-footer">↑↓ 选择 · ⏎ 确认</div>
        </div>
      )}

      {/* File preview area */}
      {uploadedFiles.length > 0 && (
        <div className="file-preview-area">
          {uploadedFiles.map((file) => {
            const isImage = file.type === 'image';
            return (
              <div
                key={file.id}
                className={`file-preview-item ${isImage ? 'is-image' : 'is-file'} ${file.status === 'failed' ? 'is-failed' : ''}`}
                title={file.error ? `${file.name} — ${file.error}` : file.name}
              >
                <div className="file-preview-thumb">
                  {snapshot && (
                    <AttachmentPreview
                      item={file}
                      session={snapshot.session}
                      onPreview={(fallbackUrl) => {
                        if (window.desktop.compose.openImagePreview) {
                          void window.desktop.compose.openImagePreview(snapshot.session, file.id, file.name).catch(() => {
                            setPreviewImage(fallbackUrl);
                          });
                        } else {
                          setPreviewImage(fallbackUrl);
                        }
                      }}
                    />
                  )}
                </div>

                {isImage ? (
                  <>
                    <span className="file-preview-name sr-only">{file.name}</span>
                    <div className={`image-status-overlay status-${file.status}`}>
                      <span className={`upload-status upload-${file.status} ${file.status === 'uploaded' ? 'sr-only' : ''}`} role="status">
                        {file.status === 'uploaded' ? '已上传' : file.status === 'uploading' ? '上传中…' : file.status === 'queued' ? '等待上传' : '上传失败'}
                      </span>
                      {file.status === 'failed' && (
                        <button
                          type="button"
                          className="upload-retry"
                          title={file.error}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (snapshot) void window.desktop.compose.retryUpload(snapshot.session, file.id).catch(error => showToastMsg('error', error.message));
                          }}
                        >
                          重试
                        </button>
                      )}
                      {file.error && <span className="upload-error sr-only">{file.error}</span>}
                    </div>
                  </>
                ) : (
                  <div className="file-preview-info">
                    <span className="file-preview-name" title={file.name}>{file.name}</span>
                    <div className="upload-meta-row">
                      <span className={`upload-status upload-${file.status}`} role="status" title={file.error || undefined}>
                        {file.status === 'uploaded' ? '已上传' : file.status === 'uploading' ? '上传中…' : file.status === 'queued' ? '等待上传' : '上传失败'}
                      </span>
                      {file.status === 'failed' && (
                        <button
                          type="button"
                          className="upload-retry"
                          title={file.error}
                          onClick={() => {
                            if (snapshot) void window.desktop.compose.retryUpload(snapshot.session, file.id).catch(error => showToastMsg('error', error.message));
                          }}
                        >
                          重试
                        </button>
                      )}
                      {file.error && <span className="upload-error" title={file.error}>{file.error}</span>}
                    </div>
                  </div>
                )}

                <button className="file-preview-remove" onClick={() => handleRemoveFile(file.id)} aria-label={`移除 ${file.name}`}>
                  <svg width="8" height="8" viewBox="0 0 8 8" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M1 1l6 6M7 1l-6 6" /></svg>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {snapshot?.intent && (
        <section className="submission-recovery" aria-label="原提交恢复">
          <div className="submission-recovery-header">
            <p className="submission-recovery-status" role="status">
              {snapshot.intent.state === 'pending' ? '有一份发布结果待核对' : snapshot.intent.deleted ? '原提交已删除，当前输入仍保留' : '原提交已确认，当前输入仍保留'}
            </p>
            {snapshot.intent.state === 'pending' && (
              <div className="submission-recovery-actions">
                <button type="button" className="recovery-btn" disabled={submitting} onClick={() => { void recover(false); }}>核对发布结果</button>
                <button type="button" className="recovery-btn primary" disabled={submitting} onClick={() => { void recover(true); }}>重试原提交</button>
              </div>
            )}
          </div>
          <details className="submission-recovery-details">
            <summary>查看原提交内容</summary>
            <p className="submission-recovery-content">{snapshot.intent.payload.content}</p>
          </details>
        </section>
      )}

      {/* Tag pills — between textarea and toolbar */}
      {tags.length > 0 && (
        <div className="tag-pills">
          {tags.map((tag) => (
            <span key={tag} className="tag-pill">
              <span>#{tag}</span>
              <button
                type="button"
                className="tag-pill-remove"
                aria-label={`移除标签 ${tag}`}
                onClick={() => handleRemoveTag(tag)}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      <footer className="compose-toolbar">
        <button className="tool-btn" title="添加标签 (#)" aria-label="添加标签" onClick={handleTagButtonClick}>
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5.5 1.5L4 14.5M12 1.5l-1.5 13M1.5 5.5h13M1.5 10.5h13" /></svg>
        </button>
        <button className="tool-btn" title="上传图片" aria-label="上传图片" onClick={handleImageClick} disabled={staging}>
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="3" width="12" height="10" rx="1.5" /><circle cx="5.5" cy="6.5" r="1.5" /><path d="M14 11l-3-3-2 2-2-2-5 5" /></svg>
        </button>
        <button className="tool-btn" title="上传附件" aria-label="上传附件" onClick={handleAttachClick} disabled={staging}>
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"><path d="M14 8.5l-5.5 5.5a3.5 3.5 0 01-5-5l6-6a2.5 2.5 0 013.5 3.5l-5.5 5.5a1 1 0 01-1.5-1.5L11 5.5" /></svg>
        </button>
        {isUploading && (
          <span
            className="uploading-indicator"
            role="progressbar"
            aria-label="附件上传进度"
            aria-valuemin={0}
            aria-valuemax={Math.max(1, uploadedFiles.length)}
            aria-valuenow={uploadedFiles.filter(item => item.status === 'uploaded').length}
          >
            {uploadedFiles.some(item => item.status === 'failed')
              ? '附件待重试'
              : `已上传 ${uploadedFiles.filter(item => item.status === 'uploaded').length}/${uploadedFiles.length || 1}`}
          </span>
        )}
        <div className="toolbar-spacer" />
        {needsCaptionHint && <span className="toolbar-hint">补充文字后可发布</span>}
        {content.length > 0 && <span className="char-count">{content.length} 字</span>}
        {loggedIn ? (
          <button className="publish-btn" onClick={publish} disabled={publishDisabled} title={publishTitle}>
            {submitting ? '…' : '发布'}<span className="hint">{shortcutHint}</span>
          </button>
        ) : (
          <button className="publish-btn login-btn" onClick={() => window.desktop.login.show()}>登录</button>
        )}
      </footer>

      <input ref={imageInputRef} type="file" multiple accept="image/*" style={{ display: 'none' }} onChange={handleFileInputChange} />
      <input ref={fileInputRef} type="file" multiple accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.txt,.zip,.rar,.md" style={{ display: 'none' }} onChange={handleFileInputChange} />

      {toast && (
        <div className={`toast ${toast.kind}`} role="status">
          <span>{toast.text}</span>
          {toast.action && (
            <button type="button" className="toast-action" onClick={toast.action.onClick}>{toast.action.label}</button>
          )}
        </div>
      )}
      {isDragOver && <div className="drag-overlay"><span>松开以上传文件</span></div>}
      {previewImage && (
        <div className="image-preview-overlay" onClick={() => setPreviewImage(null)}>
          <button type="button" className="image-preview-close" aria-label="关闭预览" onClick={() => setPreviewImage(null)}>×</button>
          <img src={previewImage} className="image-preview-img" onClick={(e) => e.stopPropagation()} alt="预览" />
        </div>
      )}
    </div>
  );
}
