/**
 * 系统托盘（支持微信风格的新提醒托盘图标闪烁）。
 */
import { Tray, Menu, nativeImage, app, shell } from 'electron';
import { showComposeWindow, hideComposeWindow, isComposeVisible, onComposeShown } from './windows/composeWindow';
import { showSettingsWindow } from './windows/settingsWindow';
import { store } from './store';
import { appIconPath } from './icons';
import { getUpdateState, installUpdate, onUpdateStateChange } from './updater';

const FLASH_INTERVAL_MS = 450;

let tray: Tray | null = null;
let normalIcon: Electron.NativeImage | null = null;
let blankIcon: Electron.NativeImage | null = null;
let flashTimer: ReturnType<typeof setInterval> | null = null;
let flashVisible = true;
let flashTooltip: string | null = null;
let offUpdateListener: (() => void) | null = null;
let offComposeShownListener: (() => void) | null = null;

function buildMenu() {
  const updateState = getUpdateState();
  const items: Electron.MenuItemConstructorOptions[] = [];

  if (updateState.status === 'downloaded') {
    items.push(
      {
        label: updateState.version ? `重启以更新 (v${updateState.version})` : '重启以更新',
        click: () => { void installUpdate(); },
      },
      { type: 'separator' },
    );
  }

  items.push(
    { label: '新建碎碎念', click: () => { stopTrayFlash(); showComposeWindow(); } },
    {
      label: '打开 Web 端',
      click: () => {
        const base = store.get('auth.apiUrl') || store.get('general.webUrl') || 'https://bbtalk.space';
        try {
          const target = new URL(base);
          target.searchParams.set('lock', '1');
          void shell.openExternal(target.toString());
        } catch {
          void shell.openExternal(base);
        }
      },
    },
    { type: 'separator' },
    { label: '设置', click: () => showSettingsWindow() },
    { type: 'separator' },
    { label: '退出', click: () => { stopTrayFlash(); (app as any)._isQuitting = true; app.quit(); } },
  );

  return Menu.buildFromTemplate(items);
}

export function refreshTrayMenu() {
  if (!tray) return;
  const updateState = getUpdateState();
  tray.setToolTip(
    flashTooltip
      ? flashTooltip
      : updateState.status === 'downloaded'
        ? `BBTalk · ${updateState.version ? `v${updateState.version} ` : ''}更新已就绪`
        : 'BBTalk',
  );
  tray.setContextMenu(buildMenu());
}

/** 开始像微信来消息一样闪烁系统托盘图标 */
export function startTrayFlash(tooltip = 'BBTalk · 要 BB 什么吗？'): void {
  if (!tray || !normalIcon) return;
  flashTooltip = tooltip;
  tray.setToolTip(tooltip);
  if (flashTimer) return;
  if (!blankIcon) {
    blankIcon = typeof nativeImage.createEmpty === 'function' ? nativeImage.createEmpty() : normalIcon;
  }
  flashVisible = true;
  flashTimer = setInterval(() => {
    if (!tray || !normalIcon || !blankIcon) return;
    flashVisible = !flashVisible;
    tray.setImage?.(flashVisible ? normalIcon : blankIcon);
  }, FLASH_INTERVAL_MS);
}

/** 停止托盘图标闪烁并恢复原图标 */
export function stopTrayFlash(): void {
  if (flashTimer) {
    clearInterval(flashTimer);
    flashTimer = null;
  }
  const wasFlashing = flashTooltip !== null;
  flashTooltip = null;
  flashVisible = true;
  if (tray && normalIcon) {
    tray.setImage?.(normalIcon);
  }
  if (wasFlashing) {
    refreshTrayMenu();
  }
}

export function isTrayFlashing(): boolean {
  return flashTimer !== null;
}

export function createTray() {
  const iconPath = appIconPath(process.platform === 'darwin' ? 'trayTemplate.png' : 'tray.png');

  let icon = nativeImage.createFromPath(iconPath);
  icon = icon.resize({ width: process.platform === 'darwin' ? 22 : 16, height: process.platform === 'darwin' ? 22 : 16 });
  if (process.platform === 'darwin') icon.setTemplateImage(true);

  normalIcon = icon;
  blankIcon = typeof nativeImage.createEmpty === 'function' ? nativeImage.createEmpty() : icon;
  tray = new Tray(icon);
  refreshTrayMenu();
  offUpdateListener?.();
  offUpdateListener = onUpdateStateChange(() => refreshTrayMenu());
  offComposeShownListener?.();
  offComposeShownListener = onComposeShown?.(() => stopTrayFlash()) ?? null;

  // 左键点击：如果正在闪烁提醒则停止闪烁并直接打开速记窗口；否则切换显隐
  tray.on('click', () => {
    if (isTrayFlashing()) {
      stopTrayFlash();
      showComposeWindow();
      return;
    }
    if (isComposeVisible()) hideComposeWindow();
    else showComposeWindow();
  });
}
