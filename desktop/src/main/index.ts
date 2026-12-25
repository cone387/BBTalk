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
import { addAppLog, initPersistentLogger } from './logger';
import { store } from './store';

function formatErrorDetail(error: unknown): string {
  if (error instanceof Error) {
    return error.stack ? `${error.message} | ${error.stack.split('\n').slice(0, 3).join(' ')}` : error.message;
  }
  return String(error);
}

const ERROR_HANDLERS_KEY = Symbol.for('bbtalk.desktop.processErrorHandlers');
function installProcessErrorHandlers() {
  const g = globalThis as Record<symbol, boolean | undefined>;
  if (!g[ERROR_HANDLERS_KEY]) {
    g[ERROR_HANDLERS_KEY] = true;
    process.on('uncaughtException', (error) => {
      console.error('[Main] uncaughtException:', error);
      addAppLog('error', `未捕获异常：${formatErrorDetail(error)}`);
    });
    process.on('unhandledRejection', (reason) => {
      console.error('[Main] unhandledRejection:', reason);
      addAppLog('error', `未处理的异步异常：${formatErrorDetail(reason)}`);
    });
  }
  app.on('render-process-gone', (_event, _webContents, details) => {
    console.error('[Main] render-process-gone:', details);
    addAppLog('error', `渲染进程异常退出：reason=${details?.reason ?? 'unknown'} exitCode=${details?.exitCode ?? -1}`);
  });
}

installProcessErrorHandlers();

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();

app.on('second-instance', () => {
  showComposeWindow();
});

app.whenReady().then(() => {
  initPersistentLogger();
  if (process.platform === 'win32') {
    app.setAppUserModelId(process.windowsStore ? 'com.chewybbtalk.desktop' : 'com.bbtalk.desktop');
  }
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
