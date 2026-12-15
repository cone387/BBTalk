import { UI } from '../theme/materials';
import { usePrivacyController } from '../hooks/privacyContext';
import React, { useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Linking, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { buildImageSource } from '../utils/imageSource';
import { getCurrentUser, logout } from '../services/auth';
import { useTheme } from '../theme/ThemeContext';
import { getApiBaseUrl } from '../config';
import { xConfirm } from '../utils/crossAlert';
import { loadSettings as loadReminderSettings } from '../services/reminders';
import { welcomeApi } from '../services/api/welcomeApi';
import { getSession, isCurrentSession } from '../services/session';
import { hapticLight } from '../utils/haptics';

function getAppVersionLabel(): string {
  try {
    const Constants = require('expo-constants').default;
    const version = Constants?.expoConfig?.version;
    const build = Constants?.platform?.ios?.buildNumber || Constants?.expoConfig?.ios?.buildNumber;
    if (version && build) return `BBTalk ${version} (Build ${build})`;
    if (version) return `BBTalk ${version}`;
  } catch {
    /* ignore in tests */
  }
  return '';
}

interface Props { onLogout: () => void; }

type MenuItem = { key: string; title: string; subtitle: string; icon: keyof typeof Ionicons.glyphMap };

interface MenuSection {
  title: string;
  items: MenuItem[];
}

const SECTIONS: MenuSection[] = [
  {
    title: '账号',
    items: [
      { key: 'account', title: '账号与安全', subtitle: '更换邮箱、修改密码与删除账号', icon: 'person-circle' },
    ],
  },
  {
    title: '个性化',
    items: [
      ...(Platform.OS === 'ios' ? [{
        key: 'reminders', title: '记录提醒', subtitle: '选一个时段，提醒自己每天记一句',
        icon: 'notifications-outline' as const,
      }] : []),
      { key: 'tags', title: '标签管理', subtitle: '整理标签、调整顺序与颜色', icon: 'pricetags-outline' },
      { key: 'theme', title: '外观', subtitle: '跟随系统、浅色与深色', icon: 'color-palette' },
      { key: 'welcome', title: '文案欢迎页', subtitle: '用自己的一句话，开始新的一天', icon: 'sunny-outline' },
    ],
  },
  {
    title: '隐私与安全',
    items: [
      { key: 'privacy', title: '防窥设置', subtitle: '自动锁定、后台预览与截图录屏', icon: 'lock-closed' },
      { key: 'lock-now', title: '立即锁定', subtitle: '隐藏历史内容，仍可快速记录', icon: 'lock-closed-outline' },
    ],
  },
  {
    title: '数据与存储',
    items: [
      { key: 'data', title: '备份与导出', subtitle: '导出记录，保留自己的副本', icon: 'swap-horizontal' },
      { key: 'advanced', title: '高级设置', subtitle: '自定义存储与缓存管理', icon: 'options-outline' },
    ],
  },
  {
    title: '其他',
    items: [
      { key: 'about', title: '帮助与关于', subtitle: '联系支持、隐私政策、版本信息', icon: 'information-circle' },
    ],
  },
];

const ROUTES: Record<string, string> = {
  reminders: 'ReminderSettings',
  account: 'AccountSecurity',
  advanced: 'AdvancedSettings',
  theme: 'ThemeSettings',
  welcome: 'WelcomeSettings',
  tags: 'TagManagement',
  privacy: 'PrivacySettings',
  storage: 'StorageSettings',
  data: 'DataManagement',
  cache: 'CacheManagement',
  about: 'About',
};

export default function SettingsScreen({ onLogout }: Props) {
  const [currentUser, setCurrentUser] = useState(getCurrentUser());
  const [failedAvatar, setFailedAvatar] = useState<string | null>(null);
  const [remindersEnabled, setRemindersEnabled] = useState<boolean | null>(null);
  const [welcomeEnabled, setWelcomeEnabled] = useState<boolean | null>(null);
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const { theme, themePreference } = useTheme();
  const c = theme.colors;
  const themeLabel = themePreference === 'system' ? '跟随系统' : theme.name;
  const versionLabel = getAppVersionLabel();

  // 页面获得焦点时刷新用户信息与关键开关状态
  useFocusEffect(useCallback(() => {
    setCurrentUser(getCurrentUser());
    let active = true;
    const session = getSession();
    if (session.scope) {
      if (Platform.OS === 'ios') {
        void loadReminderSettings()
          .then(res => { if (active && isCurrentSession(session)) setRemindersEnabled(Boolean(res?.enabled)); })
          .catch(() => {});
      }
      void welcomeApi.get()
        .then(res => { if (active && isCurrentSession(session)) setWelcomeEnabled(Boolean(res?.enabled)); })
        .catch(() => {});
    }
    return () => { active = false; };
  }, []));

  const handleLogout = () => {
    xConfirm('确认退出', '确定要退出登录吗？', async () => {
      await logout(); onLogout();
    }, undefined, { confirmText: '退出', destructive: true });
  };

  const privacy = usePrivacyController();
  const handleMenuPress = (key: string) => {
    if (key === 'lock-now') { hapticLight(); privacy?.setLocked(true); return; }
    if (key === 'privacy-policy') {
      Linking.openURL(`${getApiBaseUrl()}/privacy-policy/`);
      return;
    }
    const route = ROUTES[key];
    if (route) navigation.navigate(route);
  };

  const renderItem = (item: MenuItem, isLast: boolean) => {
    const isAction = item.key === 'lock-now';
    const rightMeta =
      item.key === 'theme'
        ? themeLabel
        : item.key === 'privacy' && privacy
          ? (privacy.privacyEnabled ? '已开启' : '未开启')
          : item.key === 'reminders' && remindersEnabled !== null
            ? (remindersEnabled ? '已开启' : '未开启')
            : item.key === 'welcome' && welcomeEnabled !== null
              ? (welcomeEnabled ? '已开启' : '未开启')
              : undefined;
    const content = (
      <View style={[styles.menuRow, !isLast && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border }]}>
        <View style={[styles.menuIcon, { backgroundColor: c.primaryLight }]}>
          <Ionicons name={item.icon as any} size={19} color={c.primary} />
        </View>
        <View style={styles.menuInfo}>
          <Text style={[styles.menuTitle, { color: c.text }]}>{item.title}</Text>
          <Text style={[styles.menuSubtitle, { color: c.textSecondary }]}>{item.subtitle}</Text>
        </View>
        {rightMeta ? <Text style={[styles.menuMeta, { color: c.textTertiary }]}>{rightMeta}</Text> : null}
        {isAction ? (
          <View style={[styles.actionPill, { backgroundColor: c.primaryLight }]}>
            <Text style={[styles.actionPillText, { color: c.primary }]}>锁定</Text>
          </View>
        ) : (
          <Ionicons name="chevron-forward" size={18} color={c.textTertiary} />
        )}
      </View>
    );

    return (
      <TouchableOpacity key={item.key} accessibilityRole="button" accessibilityLabel={item.title} accessibilityHint={item.subtitle} activeOpacity={0.6} onPress={() => handleMenuPress(item.key)}>
        {content}
      </TouchableOpacity>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: c.background }]}>
      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + UI.tabBarClearance + 48 }]}>
        {/* 用户信息卡 */}
        {currentUser && (
          <TouchableOpacity
            accessibilityRole="button" accessibilityLabel="编辑个人信息"
            style={[styles.userCard, { backgroundColor: c.cardBg }]}
            activeOpacity={0.7}
            onPress={() => navigation.navigate('ProfileEdit')}
          >
            <View style={styles.userRow}>
                <View style={[styles.avatar, { backgroundColor: c.primaryLight }]}>
                  <Text style={[styles.avatarText, { color: c.primary }]}>
                    {(currentUser.display_name || currentUser.email || '').charAt(0).toUpperCase()}
                  </Text>
                  {currentUser.avatar && currentUser.avatar !== failedAvatar &&
                    <Image source={buildImageSource(currentUser.avatar)} style={styles.avatarImage} contentFit="cover"
                      onError={() => setFailedAvatar(currentUser.avatar!)} />}
                </View>
              <View style={styles.userInfo}>
                <Text style={[styles.userName, { color: c.text }]}>
                  {currentUser.display_name || currentUser.email}
                </Text>
                {!!currentUser.display_name && !!currentUser.email && (
                  <Text style={[styles.userEmail, { color: c.textSecondary }]}>
                    {currentUser.email}
                  </Text>
                )}
              </View>
              <Ionicons name="chevron-forward" size={18} color={c.textTertiary} />
            </View>
          </TouchableOpacity>
        )}

        {/* 分组菜单 */}
        {SECTIONS.map(section => (
          <View key={section.title} style={styles.section}>
            <Text style={[styles.sectionTitle, { color: c.textSecondary }]}>{section.title}</Text>
            <View style={[styles.sectionCard, { backgroundColor: c.cardBg }]}>
              {section.items.map((item, idx) => renderItem(item, idx === section.items.length - 1))}
            </View>
          </View>
        ))}
      <View style={styles.logoutBar}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="退出登录" style={[styles.logoutBtn, { backgroundColor: c.cardBg }]} onPress={handleLogout} activeOpacity={0.7}>
          <Ionicons name="log-out-outline" size={18} color={c.danger} />
          <Text style={[styles.logoutText, { color: c.danger }]}>退出登录</Text>
        </TouchableOpacity>
      </View>
      {!!versionLabel && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="查看版本信息"
          onPress={() => navigation.navigate('About')}
          style={styles.versionFooter}
          activeOpacity={0.6}
        >
          <Text style={[styles.versionFooterText, { color: c.textTertiary }]}>{versionLabel}</Text>
        </TouchableOpacity>
      )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, paddingTop: 12, width: '100%', maxWidth: 760, alignSelf: 'center' },
  userCard: {
    borderRadius: UI.radius.card, padding: 16, marginBottom: 2,
  },
  userRow: { flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 50, height: 50, borderRadius: 25, justifyContent: 'center', alignItems: 'center', marginRight: 14, overflow: 'hidden' },
  avatarText: { fontSize: 20, fontWeight: '700' },
  avatarImage: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  userInfo: { flex: 1 },
  userName: { fontSize: 17, fontWeight: '600' },
  userEmail: { fontSize: 13, marginTop: 2 },
  section: { marginTop: 16 },
  sectionTitle: { fontSize: 13, fontWeight: '600', marginBottom: 6, marginLeft: 4 },
  sectionCard: {
    borderRadius: UI.radius.card, overflow: 'hidden',
  },
  menuRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 12, minHeight: UI.touch },
  menuIcon: { width: 32, height: 32, borderRadius: 9, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  menuInfo: { flex: 1 },
  menuTitle: { fontSize: 15, fontWeight: '600' },
  menuSubtitle: { fontSize: 12, marginTop: 2 },
  menuMeta: { fontSize: 12, marginRight: 6 },
  actionPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: UI.radius.pill },
  actionPillText: { fontSize: 12, fontWeight: '600' },
  logoutBar: { marginTop: 24 },
  logoutBtn: {
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6,
    borderRadius: UI.radius.card, minHeight: UI.touch, paddingVertical: 14,
  },
  logoutText: { fontSize: 15, fontWeight: '600' },
  versionFooter: { alignItems: 'center', paddingTop: 18, paddingBottom: 4 },
  versionFooterText: { fontSize: 12 },
});
