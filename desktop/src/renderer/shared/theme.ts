import type { ThemePreference } from '../../shared/ipc-types';

export function applyTheme(theme: ThemePreference | undefined): void {
  if (typeof document === 'undefined' || !document.documentElement) return;
  const root = document.documentElement;
  if (theme === 'light' || theme === 'dark') {
    if (root.dataset) root.dataset.theme = theme;
    else root.setAttribute?.('data-theme', theme);
  } else {
    if (root.dataset) delete root.dataset.theme;
    else root.removeAttribute?.('data-theme');
  }
}

export function subscribeThemeSync(): () => void {
  let active = true;
  const settings = typeof window !== 'undefined' ? window.desktop?.settings : undefined;
  void settings?.getPreferences?.().then(prefs => {
    if (active && prefs) applyTheme(prefs.theme);
  }).catch(() => {});
  const off = settings?.onPreferencesChanged?.(prefs => {
    if (active && prefs) applyTheme(prefs.theme);
  });
  return () => {
    active = false;
    off?.();
  };
}
