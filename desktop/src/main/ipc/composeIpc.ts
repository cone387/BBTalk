/**
 * Compose 相关 IPC：打开/关闭窗口、发布 BBTalk、草稿读写、设置与预览。
 */
import { ipcMain, dialog, app, BrowserWindow, Notification, shell } from 'electron';
import { writeFileSync } from 'node:fs';
import { showComposeWindow, hideComposeWindow, isComposeVisible, resizeComposeWindow, getComposeWindow } from '../windows/composeWindow';
import { showLoginWindow, hideLoginWindow } from '../windows/loginWindow';
import { showSettingsWindow, hideSettingsWindow } from '../windows/settingsWindow';
import { showImagePreviewWindow, closeImagePreviewWindow, getPreviewPayload, toggleImagePreviewMaximize } from '../windows/imagePreviewWindow';
import { store } from '../store';
import { assertSession, submissionSnapshot, publishSubmission, recoverSubmission, forgetSubmission } from '../submissions';
import type { DesktopPreferences, LogEntry, ReminderSettingsInput, SubmissionPayload, SubmissionSession, ThemePreference } from '../../shared/ipc-types';
import { listUploads, stageUpload, retryUpload, removeUpload, clearUploads, previewUpload } from '../uploads';
import { normalizeServer, getApiUrl, logout, getAuthState, authEvents, authenticatedFetch, getSubmissionSession } from '../auth';
import { cancelBrowserLogin } from '../browserAuth';
import { DEFAULT_HOTKEYS, getHotkeyStatus, reregisterHotkeys } from '../hotkey';
import { addAppLog, clearAppLogs, formatDiagnosticsReport, getAppLogs } from '../logger';
import { getReminderSettings, pollRemindersNow, saveReminderSettings } from '../reminders';

function normalizeTheme(value: unknown): ThemePreference {
  if (value === 'light' || value === 'dark') return value;
  return 'system';
}

function readPreferences(): DesktopPreferences {
  const general = store.get('general') || { autoStart: false, notifyOnPublish: false, reminderNotificationsEnabled: true, webUrl: 'https://bbtalk.space' };
  const hotkey = store.get('hotkey') || DEFAULT_HOTKEYS;
  return {
    autoStart: Boolean(general.autoStart),
    autoStartManagedByStore: Boolean(process.windowsStore),
    theme: normalizeTheme(general.theme),
    submitShortcut: general.submitShortcut === 'mod+enter' ? 'mod+enter' : 'enter',
    autoHideAfterPublish: Boolean(general.autoHideAfterPublish),
    notifyOnPublish: Boolean(general.notifyOnPublish),
    reminderNotificationsEnabled: general.reminderNotificationsEnabled !== false,
    hotkeys: {
      toggleCompose: hotkey.toggleCompose || DEFAULT_HOTKEYS.toggleCompose,
      newBBTalk: hotkey.newBBTalk || DEFAULT_HOTKEYS.newBBTalk,
    },
    hotkeyStatus: getHotkeyStatus(),
  };
}

function broadcastPreferences(prefs: DesktopPreferences) {
  try {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) win.webContents.send('settings:preferences-changed', prefs);
    }
  } catch { /* ignore in partial mocks */ }
}

export function isAllowedExternalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function registerComposeIpc() {
  ipcMain.handle('shell:open-external', (_, url: string) => {
    if (typeof url !== 'string' || !isAllowedExternalUrl(url)) {
      addAppLog('warn', `已拦截非法外部链接：${String(url ?? '').slice(0, 120)}`);
      throw new Error('仅支持打开 http/https 链接');
    }
    return shell.openExternal(url);
  });
  ipcMain.handle('app:quit', () => {
    (app as any)._isQuitting = true;
    app.quit();
  });

  ipcMain.handle('settings:get-version', () => app.getVersion());
  ipcMain.handle('settings:get-preferences', () => readPreferences());
  ipcMain.handle('settings:update-preferences', (_, patch: Partial<Omit<DesktopPreferences, 'hotkeyStatus'>>) => {
    const general = { ...(store.get('general') || { autoStart: false, notifyOnPublish: false, webUrl: getApiUrl() }) };
    if (typeof patch.autoStart === 'boolean' && !process.windowsStore) {
      general.autoStart = patch.autoStart;
      try {
        if (typeof app.setLoginItemSettings === 'function') {
          app.setLoginItemSettings({ openAtLogin: patch.autoStart });
        }
      } catch (error) {
        addAppLog('warn', `设置开机自启失败：${error instanceof Error ? error.message : String(error)}`);
      }
    }
    if (patch.theme === 'system' || patch.theme === 'light' || patch.theme === 'dark') {
      general.theme = patch.theme;
    }
    if (patch.submitShortcut === 'enter' || patch.submitShortcut === 'mod+enter') {
      general.submitShortcut = patch.submitShortcut;
    }
    if (typeof patch.autoHideAfterPublish === 'boolean') {
      general.autoHideAfterPublish = patch.autoHideAfterPublish;
    }
    if (typeof patch.notifyOnPublish === 'boolean') {
      general.notifyOnPublish = patch.notifyOnPublish;
    }
    if (typeof patch.reminderNotificationsEnabled === 'boolean') {
      general.reminderNotificationsEnabled = patch.reminderNotificationsEnabled;
    }
    store.set('general', general);
    if (patch.reminderNotificationsEnabled === true) {
      void pollRemindersNow();
    }

    if (patch.hotkeys) {
      const prev = store.get('hotkey') || DEFAULT_HOTKEYS;
      const nextHotkeys = {
        toggleCompose: patch.hotkeys.toggleCompose?.trim() || prev.toggleCompose || DEFAULT_HOTKEYS.toggleCompose,
        newBBTalk: patch.hotkeys.newBBTalk?.trim() || prev.newBBTalk || DEFAULT_HOTKEYS.newBBTalk,
      };
      store.set('hotkey', nextHotkeys);
      reregisterHotkeys(nextHotkeys);
    }

    const updated = readPreferences();
    broadcastPreferences(updated);
    return updated;
  });

  ipcMain.handle('logs:list', () => getAppLogs());
  ipcMain.handle('logs:add', (_, level: LogEntry['level'], message: string) => addAppLog(level, message));
  ipcMain.handle('logs:clear', () => clearAppLogs());
  ipcMain.handle('logs:export', async () => {
    try {
      const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const result = await dialog.showSaveDialog({
        title: '导出诊断日志',
        defaultPath: `bbtalk-diagnostics-${stamp}.txt`,
        filters: [{ name: 'Text Files', extensions: ['txt', 'log'] }],
      });
      if (result.canceled || !result.filePath) {
        return { ok: false, canceled: true };
      }
      const version = typeof app.getVersion === 'function' ? app.getVersion() : 'unknown';
      writeFileSync(result.filePath, formatDiagnosticsReport(version), 'utf8');
      addAppLog('info', `已导出诊断日志：${result.filePath}`);
      return { ok: true, path: result.filePath };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      addAppLog('error', `导出诊断日志失败：${msg}`);
      return { ok: false, error: msg };
    }
  });
  ipcMain.handle('reminders:get-settings', () => getReminderSettings());
  ipcMain.handle('reminders:save-settings', (_, input: ReminderSettingsInput) => saveReminderSettings(input));

  ipcMain.handle('compose:list-tags', async () => {
    const session = getSubmissionSession();
    if (!session) return [];
    try {
      const response = await authenticatedFetch('/api/v1/bbtalk/tags', { method: 'GET' }, session.generation);
      if (!response.ok) return [];
      const data = await response.json().catch(() => []);
      if (!Array.isArray(data)) return [];
      return data
        .map((item: unknown) => (typeof item === 'string' ? item : (item as { name?: string })?.name))
        .filter((name): name is string => typeof name === 'string' && name.trim().length > 0);
    } catch {
      return [];
    }
  });

  ipcMain.handle('compose:notify-publish', (_, message: string) => {
    if (!store.get('general.notifyOnPublish')) return;
    try {
      if (Notification && typeof Notification.isSupported === 'function' && Notification.isSupported()) {
        new Notification({ title: 'BBTalk', body: message || '碎碎念已发布' }).show();
      }
    } catch { /* ignore notification errors */ }
  });

  ipcMain.handle('compose:open-image-preview', async (_, session: SubmissionSession, id: string, title?: string) => {
    const data = await previewUpload(session, id);
    const uploads = listUploads(session).filter(item => item.type === 'image');
    const items = uploads.map(item => ({ id: item.id, title: item.name }));
    const index = Math.max(0, items.findIndex(item => item.id === id));
    showImagePreviewWindow({
      bytes: data.bytes,
      mimeType: data.mimeType,
      title: title || items[index]?.title || '图片预览',
      session,
      items: items.length > 0 ? items : [{ id, title: title || '图片预览' }],
      index,
    });
  });

  ipcMain.handle('preview:get-image', () => getPreviewPayload());
  ipcMain.handle('preview:select-image', async (_, index: number) => {
    const current = getPreviewPayload();
    if (!current?.session || !current.items || index < 0 || index >= current.items.length) return;
    const target = current.items[index];
    const data = await previewUpload(current.session, target.id);
    showImagePreviewWindow({
      bytes: data.bytes,
      mimeType: data.mimeType,
      title: target.title || '图片预览',
      session: current.session,
      items: current.items,
      index,
    });
  });
  ipcMain.handle('preview:toggle-maximize', () => toggleImagePreviewMaximize());
  ipcMain.handle('preview:close', () => closeImagePreviewWindow());

  ipcMain.handle('uploads:list', (_, session) => listUploads(session));
  ipcMain.handle('uploads:stage', (_, session, file) => stageUpload(session, file));
  ipcMain.handle('uploads:retry', (_, session, id) => retryUpload(session, id));
  ipcMain.handle('uploads:remove', (_, session, id) => removeUpload(session, id));
  ipcMain.handle('uploads:clear', (_, session) => clearUploads(session));
  ipcMain.handle('uploads:preview', (_, session, id) => previewUpload(session, id));

  ipcMain.handle('compose:get-pinned', () => store.get('compose.pinned') ?? false);
  ipcMain.handle('compose:set-pinned', (_, value: boolean) => {
    store.set('compose.pinned', Boolean(value));
    getComposeWindow()?.setAlwaysOnTop(Boolean(value));
  });

  ipcMain.handle('settings:save-server', (_, value: string) => {
    const url = normalizeServer(value);
    if (url !== getApiUrl()) { cancelBrowserLogin(); logout(); store.set('auth', { apiUrl: url, email: '', displayName: '' }); }
    store.set('general.webUrl', url);
    authEvents.emit('change', getAuthState());
  });

  ipcMain.handle('compose:show', () => {
    showComposeWindow();
  });

  ipcMain.handle('compose:hide', () => {
    hideComposeWindow();
  });

  ipcMain.handle('compose:toggle', () => {
    if (isComposeVisible()) {
      hideComposeWindow();
    } else {
      showComposeWindow();
    }
  });

  ipcMain.handle('compose:submission-snapshot', () => submissionSnapshot());
  ipcMain.handle('compose:publish-submission', (_, session: SubmissionSession, payload: SubmissionPayload) =>
    publishSubmission(session, { ...payload, visibility: 'private' }),
  );
  ipcMain.handle('compose:recover-submission', (_, session: SubmissionSession, retry: boolean) => recoverSubmission(session, retry));
  ipcMain.handle('compose:forget-submission', (_, session: SubmissionSession, key: string) => forgetSubmission(session, key));
  ipcMain.handle('compose:get-draft', (_, session: SubmissionSession) => {
    assertSession(session);
    return store.get('compose.drafts')?.[session.scope] ?? '';
  });
  ipcMain.handle('compose:save-draft', (_, draft: string, session: SubmissionSession) => {
    assertSession(session);
    store.set('compose.drafts', { ...store.get('compose.drafts'), [session.scope]: draft });
  });
  ipcMain.handle('compose:clear-draft', (_, session: SubmissionSession) => {
    assertSession(session);
    const drafts = { ...store.get('compose.drafts') };
    delete drafts[session.scope];
    store.set('compose.drafts', drafts);
  });

  ipcMain.handle('compose:get-api-url', () => {
    return store.get('auth.apiUrl') ?? 'https://bbtalk.space';
  });

  ipcMain.handle('compose:resize', (_, width: number, height: number) => {
    resizeComposeWindow(width, height);
  });

  ipcMain.handle('compose:get-visibility', () => 'private' as const);
  ipcMain.handle('compose:set-visibility', () => {
    store.set('compose.visibility', 'private');
  });

  ipcMain.handle('compose:open-file-dialog', async () => {
    const result = await dialog.showOpenDialog({
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg'] },
        { name: 'All Files', extensions: ['*'] },
      ],
    });
    if (result.canceled) return [];
    return result.filePaths;
  });

  ipcMain.handle('login:show', () => {
    showLoginWindow();
  });

  ipcMain.handle('login:hide', () => {
    hideLoginWindow();
  });

  ipcMain.handle('settings:show', () => {
    showSettingsWindow();
  });

  ipcMain.handle('settings:hide', () => {
    hideSettingsWindow();
  });
}
