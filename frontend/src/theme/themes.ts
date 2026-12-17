export type ThemeKey = 'light' | 'dark' | 'green' | 'rose' | 'orange'
export type ThemePreference = 'system' | ThemeKey

export interface ThemePreviewColors {
  background: string
  sidebar: string
  cardBg: string
  surfaceSecondary: string
  border: string
  text: string
  textSecondary: string
  textTertiary: string
  primary: string
  primaryLight: string
  accent: string
}

export interface WebTheme {
  key: ThemeKey
  name: string
  description: string
  isDark: boolean
  themeColor: string
  preview: ThemePreviewColors
}

const LIGHT_BASE_PREVIEW = {
  background: '#F8F9FB',
  sidebar: '#F3F4F7',
  cardBg: '#FFFFFF',
  surfaceSecondary: '#F2F4F8',
  border: '#E5E7EB',
  text: '#111827',
  textSecondary: '#626B7A',
  textTertiary: '#78818F',
}

export const WEB_THEMES: WebTheme[] = [
  {
    key: 'light',
    name: '默认蓝',
    description: '清爽通透，与桌面端默认浅色一致',
    isDark: false,
    themeColor: '#F8F9FB',
    preview: {
      ...LIGHT_BASE_PREVIEW,
      primary: '#2563EB',
      primaryLight: '#EFF6FF',
      accent: '#7C3AED',
    },
  },
  {
    key: 'dark',
    name: '深色',
    description: '柔和夜色护眼，夜间记录更专注',
    isDark: true,
    themeColor: '#181B22',
    preview: {
      background: '#181B22',
      sidebar: '#14161A',
      cardBg: '#20242D',
      surfaceSecondary: '#262B36',
      border: '#334155',
      text: '#F1F5F9',
      textSecondary: '#94A3B8',
      textTertiary: '#7B8BA2',
      primary: '#3B82F6',
      primaryLight: '#1E3A5F',
      accent: '#8B5CF6',
    },
  },
  {
    key: 'green',
    name: '清新绿',
    description: '自然舒缓的森系点缀色',
    isDark: false,
    themeColor: '#F8F9FB',
    preview: {
      ...LIGHT_BASE_PREVIEW,
      primary: '#059669',
      primaryLight: '#ECFDF5',
      accent: '#10B981',
    },
  },
  {
    key: 'rose',
    name: '玫瑰红',
    description: '温暖明快的珊瑚玫瑰色调',
    isDark: false,
    themeColor: '#F8F9FB',
    preview: {
      ...LIGHT_BASE_PREVIEW,
      primary: '#E11D48',
      primaryLight: '#FFF1F2',
      accent: '#F43F5E',
    },
  },
  {
    key: 'orange',
    name: '活力橙',
    description: '轻盈有温度的日落橙点缀',
    isDark: false,
    themeColor: '#F8F9FB',
    preview: {
      ...LIGHT_BASE_PREVIEW,
      primary: '#EA580C',
      primaryLight: '#FFF7ED',
      accent: '#F97316',
    },
  },
]

export const THEME_STORAGE_KEY = 'bbtalk_theme_key'

export function isValidThemePreference(value: string | null | undefined): value is ThemePreference {
  return value === 'system' || WEB_THEMES.some(t => t.key === value)
}

export function getThemeByKey(key: ThemeKey): WebTheme {
  return WEB_THEMES.find(t => t.key === key) ?? WEB_THEMES[0]
}
