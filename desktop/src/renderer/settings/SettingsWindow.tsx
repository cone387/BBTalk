/**
 * 独立设置窗口 — 现代桌面连续滚动导航 UI（左侧品牌与跟随高亮侧栏 + 右侧分组设置画布）
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AuthState, DesktopPreferences, LogEntry, ReminderSettings, UpdateState } from '../../shared/ipc-types';
import { applyTheme } from '../shared/theme';
import { GeneralTab, type HotkeyField } from './components/GeneralTab';
import { AccountTab } from './components/AccountTab';
import { LogsTab } from './components/LogsTab';
import { AboutTab } from './components/AboutTab';
import logoUrl from '../../../resources/icon.png';

type NavKey = 'general' | 'account' | 'logs' | 'about';

const NAV_ORDER: NavKey[] = ['general', 'account', 'logs', 'about'];

const DEFAULT_PREFS: DesktopPreferences = {
  autoStart: false,
  theme: 'system',
  submitShortcut: 'enter',
  autoHideAfterPublish: false,
  notifyOnPublish: false,
  reminderNotificationsEnabled: true,
  hotkeys: {
    toggleCompose: 'Alt+B',
    newBBTalk: 'CommandOrControl+Shift+N',
  },
  hotkeyStatus: { toggleCompose: true, newBBTalk: true },
};

const NAV_META: Record<NavKey, { title: string; subtitle: string }> = {
  general: { title: '通用设置', subtitle: '配置服务器连接、外观主题、桌面行为与全局快捷键' },
  account: { title: '账号与连接', subtitle: '管理当前登录状态与快速访问 Web 端' },
  logs: { title: '运行日志', subtitle: '查看登录、上传、同步与更新过程中的诊断记录' },
  about: { title: '关于 BBTalk', subtitle: '版本信息与桌面客户端自动更新' },
};

function eventToAccelerator(e: React.KeyboardEvent): string | null {
  const key = e.key;
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(key)) return null;
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push('CommandOrControl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');
  if (!parts.length) return null;
  const normalized = key.length === 1 ? key.toUpperCase() : key;
  parts.push(normalized);
  return parts.join('+');
}

export function SettingsWindow() {
  const [activeNav, setActiveNav] = useState<NavKey>('general');
  const [apiUrl, setApiUrl] = useState('');
  const [loggedIn, setLoggedIn] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [authState, setAuthState] = useState<AuthState | null>(null);
  const [version, setVersion] = useState('');
  const [updateState, setUpdateState] = useState<UpdateState>({ status: 'idle' });
  const [prefs, setPrefs] = useState<DesktopPreferences>(DEFAULT_PREFS);
  const [recordingHotkey, setRecordingHotkey] = useState<HotkeyField | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [copiedLogs, setCopiedLogs] = useState(false);
  const [exportNotice, setExportNotice] = useState('');
  const [reminderSettings, setReminderSettings] = useState<ReminderSettings | null>(null);
  const [reminderSaving, setReminderSaving] = useState(false);
  const [reminderError, setReminderError] = useState('');

  const contentRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef<Record<NavKey, HTMLDivElement | null>>({
    general: null,
    account: null,
    logs: null,
    about: null,
  });
  const scrollLockRef = useRef(0);

  const scrollToSection = useCallback((key: NavKey) => {
    setActiveNav(key);
    scrollLockRef.current = Date.now() + 520;
    const container = contentRef.current;
    const target = sectionRefs.current[key];
    if (!container || !target) return;
    if (typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (typeof container.scrollTo === 'function') {
      container.scrollTo({ top: target.offsetTop - 16, behavior: 'smooth' });
    }
  }, []);

  const handleContentScroll = useCallback(() => {
    if (Date.now() < scrollLockRef.current) return;
    const container = contentRef.current;
    if (!container) return;

    const { scrollTop, scrollHeight, clientHeight } = container;
    // Near bottom → highlight last section
    if (scrollHeight > clientHeight && scrollTop + clientHeight >= scrollHeight - 24) {
      setActiveNav('about');
      return;
    }

    const threshold = scrollTop + 56;
    let current: NavKey = 'general';
    for (const key of NAV_ORDER) {
      const el = sectionRefs.current[key];
      if (!el) continue;
      if (el.offsetTop <= threshold) {
        current = key;
      }
    }
    setActiveNav(current);
  }, []);

  // Esc closes settings window (unless recording a hotkey)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (recordingHotkey) {
          setRecordingHotkey(null);
          return;
        }
        e.preventDefault();
        void window.desktop.settings.hide();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [recordingHotkey]);

  useEffect(() => {
    const off = window.desktop.updates.onChanged(setUpdateState);
    void window.desktop.updates.getState().then(setUpdateState);
    return off;
  }, []);

  useEffect(() => {
    void window.desktop.compose.getApiUrl().then(setApiUrl);
    void window.desktop.settings.getVersion().then(setVersion);
    void window.desktop.settings.getPreferences?.().then(p => {
      if (p) { setPrefs(p); applyTheme(p.theme); }
    }).catch(() => {});
    const offPrefs = window.desktop.settings.onPreferencesChanged?.(p => {
      if (p) { setPrefs(p); applyTheme(p.theme); }
    });
    const offNav = window.desktop.settings.onNavigate?.(tab => {
      if (tab === 'general' || tab === 'account' || tab === 'logs' || tab === 'about') {
        scrollToSection(tab);
      }
    });
    const update = (state: AuthState) => {
      setAuthState(state);
      setLoggedIn(state.status === 'authenticated' || state.status === 'offline');
    };
    void window.desktop.auth.getState().then(update);
    const offAuth = window.desktop.auth.onStateChanged(update);
    return () => { offAuth(); offPrefs?.(); offNav?.(); };
  }, [scrollToSection]);

  // Load & subscribe logs continuously so scrolling to the Logs section is instant
  useEffect(() => {
    let active = true;
    const readLocalLogs = (): LogEntry[] => {
      try {
        const stored = localStorage.getItem('__bbtalk_logs');
        return stored ? JSON.parse(stored) : [];
      } catch {
        return [];
      }
    };
    const mergeLogs = (mainLogs: LogEntry[]) => {
      if (!active) return;
      const localLogs = readLocalLogs();
      const combined = [...mainLogs, ...localLogs].sort((a, b) => a.timestamp - b.timestamp);
      setLogs(combined);
    };
    if (window.desktop.settings.getLogs) {
      void window.desktop.settings.getLogs().then(mergeLogs).catch(() => mergeLogs([]));
    } else {
      mergeLogs([]);
    }
    const off = window.desktop.settings.onLogsChanged?.(mainLogs => mergeLogs(mainLogs));
    return () => { active = false; off?.(); };
  }, []);

  useEffect(() => {
    if (!loggedIn || !window.desktop.settings.getReminderSettings) {
      setReminderSettings(null);
      return;
    }
    let active = true;
    void window.desktop.settings.getReminderSettings()
      .then(data => { if (active && data) { setReminderSettings(data); setReminderError(''); } })
      .catch(() => { /* ignore when offline */ });
    return () => { active = false; };
  }, [loggedIn]);

  const updateReminder = async (patch: Partial<ReminderSettings>) => {
    if (!reminderSettings || !window.desktop.settings.saveReminderSettings || reminderSaving) return;
    const next: ReminderSettings = { ...reminderSettings, ...patch };
    if (next.minimum > next.maximum) {
      if (patch.minimum !== undefined) next.maximum = next.minimum;
      else next.minimum = next.maximum;
    }
    if (next.end - next.start < next.maximum * 30) {
      setReminderError('请延长提醒时段或减少每日提醒次数');
      return;
    }
    setReminderSaving(true);
    setReminderError('');
    try {
      const savedSettings = await window.desktop.settings.saveReminderSettings({
        enabled: next.enabled,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || next.timezone || 'UTC',
        start: next.start,
        end: next.end,
        minimum: next.minimum,
        maximum: next.maximum,
        revision: reminderSettings.revision,
        receiver: reminderSettings.receiver,
      });
      setReminderSettings(prev => ({ ...savedSettings, delivery_enabled: prev?.delivery_enabled }));
    } catch (error) {
      setReminderError(error instanceof Error ? error.message : '保存提醒设置失败');
      void window.desktop.settings.getReminderSettings?.()
        .then(fresh => { if (fresh) setReminderSettings(fresh); })
        .catch(() => {});
    } finally {
      setReminderSaving(false);
    }
  };

  const updatePref = async (patch: Partial<Omit<DesktopPreferences, 'hotkeyStatus'>>) => {
    if (patch.theme) applyTheme(patch.theme);
    try {
      const next = await window.desktop.settings.updatePreferences?.(patch);
      if (next) {
        setPrefs(next);
        applyTheme(next.theme);
      }
    } catch { /* ignore */ }
  };

  const handleSave = async () => {
    setSaveError(''); setSaved(false);
    try {
      await window.desktop.settings.saveServer(apiUrl);
      setApiUrl(await window.desktop.compose.getApiUrl());
      setSaved(true);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : '保存失败');
    }
  };

  const handleLogout = async () => {
    await window.desktop.auth.logout();
    setLoggedIn(false);
  };

  const handleCheckUpdate = async () => {
    try {
      if (updateState.status === 'downloaded') await window.desktop.updates.install();
      else if (updateState.status === 'available') await window.desktop.updates.download();
      else await window.desktop.updates.check();
    } catch {
      setUpdateState({ status: 'error', message: '更新操作失败，请重试。' });
    }
  };

  const handleClearLogs = () => {
    localStorage.removeItem('__bbtalk_logs');
    void window.desktop.settings.clearLogs?.();
    setLogs([]);
  };

  const formatTime = (ts: number) => {
    const d = new Date(ts);
    return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}:${d.getSeconds().toString().padStart(2, '0')}`;
  };

  const handleCopyLogs = async (visibleLogs: LogEntry[]) => {
    const text = visibleLogs.map(l => `[${formatTime(l.timestamp)}] [${l.level.toUpperCase()}] ${l.message}`).join('\n');
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedLogs(true);
      window.setTimeout(() => setCopiedLogs(false), 1800);
    } catch { /* ignore */ }
  };

  const handleExportLogs = async () => {
    try {
      const result = await window.desktop.settings.exportLogs?.();
      if (!result || result.canceled) return;
      if (result.ok) {
        setExportNotice('诊断日志已导出');
      } else {
        setExportNotice(result.error ? `导出失败：${result.error}` : '导出失败，请重试');
      }
      window.setTimeout(() => setExportNotice(''), 3500);
    } catch {
      setExportNotice('导出失败，请重试');
      window.setTimeout(() => setExportNotice(''), 3500);
    }
  };

  const openServerPath = (path: string) => {
    const base = apiUrl || 'https://bbtalk.space';
    try {
      const target = new URL(path, base);
      void window.desktop.shell?.openExternal?.(target.toString());
    } catch {
      void window.desktop.shell?.openExternal?.(`https://bbtalk.space${path}`);
    }
  };

  const handleHotkeyKeyDown = (field: HotkeyField, e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (recordingHotkey !== field) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') {
      setRecordingHotkey(null);
      return;
    }
    const accelerator = eventToAccelerator(e);
    if (!accelerator) return;
    setRecordingHotkey(null);
    void updatePref({ hotkeys: { ...prefs.hotkeys, [field]: accelerator } });
  };

  const statusTone = authState?.status === 'offline'
    ? 'offline'
    : authState?.status === 'restoring'
      ? 'restoring'
      : loggedIn
        ? 'online'
        : 'signed-out';

  const meta = NAV_META[activeNav];

  return (
    <div className="settings-root">
      <div className="settings-layout">
        {/* Left sidebar */}
        <aside className="settings-sidebar">
          <div className="settings-brand">
            <img src={logoUrl} alt="" width="24" height="24" className="settings-brand-logo" draggable={false} />
            <div className="settings-brand-text">
              <span className="settings-brand-name">BBTalk</span>
              <span className="settings-brand-sub">Desktop 设置</span>
            </div>
          </div>

          <nav className="settings-nav" aria-label="设置导航">
            <button className={`settings-nav-item ${activeNav === 'general' ? 'active' : ''}`} onClick={() => scrollToSection('general')}>
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="8" cy="8" r="2.2" />
                <path d="M8 1.8v2M8 12.2v2M1.8 8h2M12.2 8h2M3.6 3.6l1.4 1.4M11 11l1.4 1.4M12.4 3.6L11 5M5 11l-1.4 1.4" />
              </svg>
              <span>通用</span>
            </button>
            <button className={`settings-nav-item ${activeNav === 'account' ? 'active' : ''}`} onClick={() => scrollToSection('account')}>
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="8" cy="5.5" r="3" />
                <path d="M2.5 14c0-2.8 2.4-5 5.5-5s5.5 2.2 5.5 5" />
              </svg>
              <span>账号</span>
            </button>
            <button className={`settings-nav-item ${activeNav === 'logs' ? 'active' : ''}`} onClick={() => scrollToSection('logs')}>
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M2.5 4h11M2.5 8h8M2.5 12h6" />
              </svg>
              <span>日志</span>
              {logs.length > 0 && <span className="settings-nav-count">{logs.length}</span>}
            </button>
            <button className={`settings-nav-item ${activeNav === 'about' ? 'active' : ''}`} onClick={() => scrollToSection('about')}>
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="8" cy="8" r="6" />
                <path d="M8 5v3.2M8 11v.4" />
              </svg>
              <span>关于</span>
              {updateState.status === 'downloaded' && <span className="settings-nav-dot" title="有新版本可安装" aria-label="可更新" />}
            </button>
          </nav>

          <div className="settings-sidebar-footer">
            <span className={`settings-sidebar-dot ${loggedIn ? 'active' : ''} tone-${statusTone}`} />
            <span className="settings-sidebar-ver">{version ? `v${version}` : 'Desktop'}</span>
          </div>
        </aside>

        {/* Right main canvas */}
        <div className="settings-main">
          <header className="settings-header">
            <div className="settings-header-text">
              <h1 className="settings-header-title settings-title">{meta.title}</h1>
              <p className="settings-header-sub">{meta.subtitle}</p>
            </div>
            <button className="settings-close-btn" onClick={() => window.desktop.settings.hide()} aria-label="关闭" title="关闭 (Esc)">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                <path d="M2 2l8 8M10 2l-8 8" />
              </svg>
            </button>
          </header>

          <div ref={contentRef} className="settings-content" onScroll={handleContentScroll}>
            <div className="settings-scroll-stack">
              <div
                ref={el => { sectionRefs.current.general = el; }}
                className="settings-chapter"
                data-section="general"
              >
                <GeneralTab
                  apiUrl={apiUrl}
                  onApiUrlChange={(value) => { setApiUrl(value); if (saved) setSaved(false); if (saveError) setSaveError(''); }}
                  saved={saved}
                  saveError={saveError}
                  onSaveServer={() => { void handleSave(); }}
                  prefs={prefs}
                  onUpdatePref={(patch) => { void updatePref(patch); }}
                  recordingHotkey={recordingHotkey}
                  onToggleRecordHotkey={(field) => setRecordingHotkey(prev => (prev === field ? null : field))}
                  onHotkeyKeyDown={handleHotkeyKeyDown}
                  onCancelRecordHotkey={() => setRecordingHotkey(null)}
                  loggedIn={loggedIn}
                  reminderSettings={reminderSettings}
                  reminderSaving={reminderSaving}
                  reminderError={reminderError}
                  onUpdateReminder={(patch) => { void updateReminder(patch); }}
                />
              </div>

              <div
                ref={el => { sectionRefs.current.account = el; }}
                className="settings-chapter"
                data-section="account"
              >
                <div className="settings-chapter-header">
                  <h2 className="settings-chapter-title">{NAV_META.account.title}</h2>
                  <p className="settings-chapter-sub">{NAV_META.account.subtitle}</p>
                </div>
                <AccountTab
                  authState={authState}
                  loggedIn={loggedIn}
                  apiUrl={apiUrl}
                  onLogout={() => { void handleLogout(); }}
                  onLogin={() => { void window.desktop.login.show(); }}
                  onOpenWeb={() => {
                  const base = apiUrl || 'https://bbtalk.space';
                  try {
                    const target = new URL(base);
                    target.searchParams.set('lock', '1');
                    void window.desktop.shell?.openExternal?.(target.toString());
                  } catch {
                    void window.desktop.shell?.openExternal?.(base);
                  }
                }}
                />
              </div>

              <div
                ref={el => { sectionRefs.current.logs = el; }}
                className="settings-chapter"
                data-section="logs"
              >
                <div className="settings-chapter-header">
                  <h2 className="settings-chapter-title">{NAV_META.logs.title}</h2>
                  <p className="settings-chapter-sub">{NAV_META.logs.subtitle}</p>
                </div>
                <LogsTab
                  logs={logs}
                  copiedLogs={copiedLogs}
                  onCopyLogs={(visibleLogs) => { void handleCopyLogs(visibleLogs); }}
                  onExportLogs={() => { void handleExportLogs(); }}
                  onClearLogs={handleClearLogs}
                  formatTime={formatTime}
                />
              </div>

              <div
                ref={el => { sectionRefs.current.about = el; }}
                className="settings-chapter"
                data-section="about"
              >
                <div className="settings-chapter-header">
                  <h2 className="settings-chapter-title">{NAV_META.about.title}</h2>
                  <p className="settings-chapter-sub">{NAV_META.about.subtitle}</p>
                </div>
                <AboutTab
                  logoUrl={logoUrl}
                  version={version}
                  updateState={updateState}
                  onCheckUpdate={() => { void handleCheckUpdate(); }}
                  onOpenReleases={() => { void window.desktop.shell.openExternal('https://bbtalk.space/about'); }}
                  onOpenPrivacy={() => { openServerPath('/privacy-policy'); }}
                  onOpenSupport={() => { openServerPath('/support/'); }}
                  onExportLogs={() => { void handleExportLogs(); }}
                  exportNotice={exportNotice}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
