/**
 * Electron 主进程入口。
 */
import './appIdentity';
import { app, BrowserWindow, powerMonitor } from 'electron';
import { registerComposeIpc } from './ipc/composeIpc';
import { registerAuthIpc } from './ipc/authIpc';
import { tryRestoreSession } from './auth';
import { createTray } from './tray';
import { registerHotkeys, unregisterHotkeys } from './hotkey';
import { getComposeWindow, hideComposeWindow, showComposeWindow } from './windows/composeWindow';
import { cancelBrowserLogin } from './browserAuth';
import { setupCsp } from './security';
import { registerUpdater } from './updater';
import { pollRemindersNow, startReminderPoller, stopReminderPoller } from './reminders';
import { store } from './store';

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();

app.on('second-instance', () => {
  showComposeWindow();
});

app.whenReady().then(() => {
  if (process.platform === 'win32') app.setAppUserModelId('com.chewybbtalk.desktop');
  setupCsp();
  registerComposeIpc();
  registerAuthIpc();
  registerUpdater();
  registerHotkeys(store.get('hotkey'));
  createTray();
  showComposeWindow();
  powerMonitor.on('resume', () => { void tryRestoreSession().then((ok) => { if (ok) void pollRemindersNow(); }); });

  // 启动时尝试恢复登录态
  tryRestoreSession().then((ok) => {
    console.log('[Auth] session restore:', ok ? 'success' : 'no saved session');
    startReminderPoller();
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      showComposeWindow();
    }
  });
});

app.on('before-quit', event => {
  (app as any)._isQuitting = true;
  cancelBrowserLogin();
  const compose = getComposeWindow();
  if (compose && !compose.isDestroyed()) {
    event.preventDefault();
    compose.once('closed', () => app.quit());
    hideComposeWindow();
  }
});

app.on('will-quit', () => {
  stopReminderPoller();
  unregisterHotkeys();
});

app.on('window-all-closed', () => {
  // no-op：后台常驻托盘工具
});
