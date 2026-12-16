/**
 * Login 窗口：独立的登录弹窗。
 */
import { BrowserWindow } from 'electron';
import { initialWindowBounds, trackWindowPosition } from './windowPlacement';
import { suspendBallForWindow } from './ballWindow';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { appIconPath } from '../icons';
import { cancelBrowserLogin } from '../browserAuth';

let loginWindow: BrowserWindow | null = null;

const __dirname = dirname(fileURLToPath(import.meta.url));

const LOGIN_WIDTH = 400;
const LOGIN_HEIGHT = 540;

export function showLoginWindow(): void {
  if (loginWindow && !loginWindow.isDestroyed()) {
    loginWindow.focus();
    return;
  }

  const { x, y, width, height } = initialWindowBounds('login', LOGIN_WIDTH, LOGIN_HEIGHT, {
    minWidth: 360,
    minHeight: 460,
  });


  loginWindow = new BrowserWindow({
    x,
    y,
    width,
    height,
    minWidth: 360,
    minHeight: 460,
    frame: false,
    transparent: true,
    resizable: true,
    alwaysOnTop: false,
    icon: appIconPath(),
    skipTaskbar: false,
    show: false,
    backgroundColor: '#00000000',
    roundedCorners: true,
    webPreferences: {
      preload: resolve(__dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  trackWindowPosition(loginWindow, 'login');
  suspendBallForWindow(loginWindow);
  loginWindow.once('ready-to-show', () => {
    loginWindow?.show();
    loginWindow?.focus();
  });

  loginWindow.on('closed', () => {
    cancelBrowserLogin();
    loginWindow = null;
  });

  if (process.env['ELECTRON_RENDERER_URL']) {
    loginWindow.loadURL(`${process.env['ELECTRON_RENDERER_URL']}/login/index.html`);
  } else {
    loginWindow.loadFile(resolve(__dirname, '../renderer/login/index.html'));
  }
}

export function hideLoginWindow(): void {
  if (loginWindow && !loginWindow.isDestroyed()) {
    loginWindow.destroy();
    loginWindow = null;
  }
}
