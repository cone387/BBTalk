import * as electron from 'electron';

/**
 * Electron 运行时优先使用 Chromium 的 net.fetch，自动遵循系统代理（如 Clash/VPN/企业代理）；
 * 在单测环境未 mock electron.net 时自动回退到全局 fetch。
 */
export function desktopFetch(input: string, init?: RequestInit): Promise<Response> {
  if (process.env.BBTALK_INTEGRATION_USER_DATA) {
    return fetch(input, init);
  }
  try {
    const netFetch = (electron as { net?: { fetch?: typeof fetch } }).net?.fetch;
    if (typeof netFetch === 'function') {
      return netFetch(input, init);
    }
  } catch {
    // Partial electron mocks in unit tests may throw on missing `net` export.
  }
  return fetch(input, init);
}
