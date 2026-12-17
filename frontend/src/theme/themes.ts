export type ThemeMode = 'system' | 'light' | 'dark'
export type ThemeAccent = 'blue' | 'green' | 'rose' | 'orange'
// Backward-compatible legacy preference keys
export type ThemeKey = 'light' | 'dark' | 'green' | 'rose' | 'orange'
export type ThemePreference = 'system' | ThemeKey

export interface AccentOption {
  key: ThemeAccent
  name: string
  description: string
  primary: string
  primaryDark: string
  soft: string
}

export const THEME_ACCENTS: AccentOption[] = [
  { key: 'blue', name: '默认蓝', description: '清爽专注，与桌面端一致', primary: '#2563EB', primaryDark: '#3B82F6', soft: '#EFF6FF' },
  { key: 'green', name: '清新绿', description: '自然舒缓的森系点缀', primary: '#059669', primaryDark: '#10B981', soft: '#ECFDF5' },
  { key: 'rose', name: '玫瑰红', description: '温暖明快的珊瑚玫瑰', primary: '#E11D48', primaryDark: '#F43F5E', soft: '#FFF1F2' },
  { key: 'orange', name: '活力橙', description: '轻盈有温度的日落橙', primary: '#EA580C', primaryDark: '#F97316', soft: '#FFF7ED' },
]

export const THEME_STORAGE_KEY = 'bbtalk_theme_key'
export const THEME_MODE_KEY = 'bbtalk_theme_mode'
export const THEME_ACCENT_KEY = 'bbtalk_theme_accent'

export function isValidThemeMode(value: string | null | undefined): value is ThemeMode {
  return value === 'system' || value === 'light' || value === 'dark'
}

export function isValidThemeAccent(value: string | null | undefined): value is ThemeAccent {
  return value === 'blue' || value === 'green' || value === 'rose' || value === 'orange'
}

export function getAccentByKey(key: ThemeAccent): AccentOption {
  return THEME_ACCENTS.find(a => a.key === key) ?? THEME_ACCENTS[0]
}
