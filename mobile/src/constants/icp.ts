export const MIIT_BEIAN_URL = 'https://beian.miit.gov.cn/';
export const DEFAULT_APP_ICP_NUMBER = '皖ICP备19000876号-5A';

export function getAppIcpNumber(): string {
  try {
    const Constants = require('expo-constants').default;
    const extra = Constants?.expoConfig?.extra as { appIcpNumber?: string } | undefined;
    if (typeof extra?.appIcpNumber === 'string') {
      return extra.appIcpNumber.trim();
    }
  } catch {
    /* ignore in unit tests that do not mock expo-constants */
  }
  return DEFAULT_APP_ICP_NUMBER;
}
