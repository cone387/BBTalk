import { UI } from '../theme/materials';
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, THEMES, type Theme } from '../theme/ThemeContext';
import { hapticSelection } from '../utils/haptics';

function MiniAppThumbnail({ theme: t }: { theme: Theme }) {
  const tc = t.colors;
  return (
    <View style={[styles.miniCanvas, { backgroundColor: tc.background }]}>
      {/* 迷你顶栏 */}
      <View style={styles.miniHeader}>
        <Text style={[styles.miniBrand, { color: tc.text }]} numberOfLines={1}>BBTalk</Text>
        <View style={[styles.miniSearchPill, { backgroundColor: tc.surfaceSecondary }]}>
          <Ionicons name="search" size={8} color={tc.textTertiary} />
        </View>
      </View>

      {/* 迷你真实记录卡片 1 */}
      <View style={[styles.miniPostCard, { backgroundColor: tc.cardBg, borderColor: tc.borderLight }]}>
        <Text style={[styles.miniPostText, { color: tc.text }]} numberOfLines={2}>
          傍晚的风很温柔，随手记下这一刻。
        </Text>
        <View style={styles.miniTagRow}>
          <View style={[styles.miniTag, { backgroundColor: tc.primaryLight }]}>
            <View style={[styles.miniTagDot, { backgroundColor: tc.primary }]} />
            <Text style={[styles.miniTagText, { color: tc.primary }]}>日常</Text>
          </View>
          <View style={[styles.miniTag, { backgroundColor: tc.surfaceSecondary }]}>
            <View style={[styles.miniTagDot, { backgroundColor: tc.accent }]} />
            <Text style={[styles.miniTagText, { color: tc.textSecondary }]}>灵感</Text>
          </View>
        </View>
        <Text style={[styles.miniTime, { color: tc.textTertiary }]}>刚刚</Text>
      </View>

      {/* 迷你真实记录卡片 2（营造真实信息流层次） */}
      <View style={[styles.miniPostCardSecondary, { backgroundColor: tc.cardBg, borderColor: tc.borderLight }]}>
        <Text style={[styles.miniPostTextSub, { color: tc.textSecondary }]} numberOfLines={1}>
          记下一句喜欢的话，留给明天。
        </Text>
      </View>

      {/* 迷你悬浮新建按钮 */}
      <View style={[styles.miniFab, { backgroundColor: tc.primary }]}>
        <Ionicons name="add" size={12} color="#fff" />
      </View>

      {/* 迷你底部胶囊导航 */}
      <View style={[styles.miniTabBar, { backgroundColor: tc.cardBg, borderColor: tc.borderLight }]}>
        <View style={[styles.miniTabActive, { backgroundColor: tc.primaryLight }]}>
          <View style={[styles.miniTabDot, { backgroundColor: tc.primary }]} />
        </View>
        <View style={[styles.miniTabDot, { backgroundColor: tc.textTertiary }]} />
        <View style={[styles.miniTabDot, { backgroundColor: tc.textTertiary }]} />
      </View>
    </View>
  );
}

function SystemSplitThumbnail() {
  const light = THEMES.find(t => t.key === 'default') ?? THEMES[0];
  const dark = THEMES.find(t => t.key === 'dark') ?? THEMES[THEMES.length - 1];
  return (
    <View style={[styles.splitThumb, { borderColor: light.colors.border }]}>
      <View style={[styles.splitHalf, { backgroundColor: light.colors.background }]}>
        <View style={[styles.splitCard, { backgroundColor: light.colors.cardBg }]}>
          <View style={[styles.splitLine, { backgroundColor: light.colors.text, width: '75%' }]} />
          <View style={[styles.splitLine, { backgroundColor: light.colors.primary, width: '48%' }]} />
        </View>
      </View>
      <View style={[styles.splitHalf, { backgroundColor: dark.colors.background }]}>
        <View style={[styles.splitCard, { backgroundColor: dark.colors.cardBg }]}>
          <View style={[styles.splitLine, { backgroundColor: dark.colors.text, width: '75%' }]} />
          <View style={[styles.splitLine, { backgroundColor: dark.colors.primary, width: '48%' }]} />
        </View>
      </View>
    </View>
  );
}

export default function ThemeSettingsScreen() {
  const { theme, setThemeKey, themePreference } = useTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const systemActive = themePreference === 'system';

  return (
    <View style={[styles.container, { backgroundColor: c.background }]}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 28 }]}>
        <Text style={[styles.hint, { color: c.textSecondary }]}>选择你喜欢的主题风格</Text>

        {/* 跟随系统卡片 */}
        <TouchableOpacity
          accessibilityRole="radio"
          accessibilityLabel="跟随系统"
          accessibilityState={{ selected: systemActive }}
          onPress={() => { hapticSelection(); setThemeKey('system'); }}
          activeOpacity={0.75}
          style={[
            styles.systemCard,
            {
              backgroundColor: c.cardBg,
              borderColor: systemActive ? c.primary : c.borderLight,
              borderWidth: systemActive ? 2 : 1,
            },
          ]}
        >
          <SystemSplitThumbnail />
          <View style={{ flex: 1 }}>
            <Text style={[styles.systemTitle, { color: c.text }]}>跟随系统</Text>
            <Text style={{ color: c.textSecondary, fontSize: 12.5, marginTop: 2 }}>随设备自动切换浅色与深色</Text>
            {systemActive && (
              <Text style={{ color: c.primary, fontSize: 11.5, fontWeight: '500', marginTop: 4 }}>
                当前生效：{theme.name}
              </Text>
            )}
          </View>
          {systemActive ? (
            <Ionicons name="checkmark-circle" size={22} color={c.primary} />
          ) : (
            <View style={[styles.radioRing, { borderColor: c.border }]} />
          )}
        </TouchableOpacity>

        {/* 2 列真实卡片缩略图画廊 */}
        <View style={styles.grid}>
          {THEMES.map(t => {
            const active = t.key === themePreference;
            return (
              <TouchableOpacity
                key={t.key}
                style={[
                  styles.themeTile,
                  {
                    backgroundColor: c.cardBg,
                    borderColor: active ? t.colors.primary : c.borderLight,
                    borderWidth: active ? 2 : 1,
                  },
                ]}
                onPress={() => { hapticSelection(); setThemeKey(t.key); }}
                activeOpacity={0.8}
                accessibilityRole="radio"
                accessibilityLabel={`${t.name}主题`}
                accessibilityState={{ selected: active }}
              >
                <MiniAppThumbnail theme={t} />
                <View style={[styles.tileFooter, { backgroundColor: c.cardBg, borderTopColor: c.borderLight }]}>
                  <View style={styles.tileNameRow}>
                    <View style={[styles.themeAccentDot, { backgroundColor: t.colors.primary }]} />
                    <Text style={[styles.tileName, { color: c.text }]} numberOfLines={1}>{t.name}</Text>
                  </View>
                  {active ? (
                    <Ionicons name="checkmark-circle" size={19} color={t.colors.primary} />
                  ) : (
                    <View style={[styles.radioRingSmall, { borderColor: c.border }]} />
                  )}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, width: '100%', maxWidth: 760, alignSelf: 'center' },
  hint: { fontSize: 13, marginBottom: 12, marginLeft: 4 },

  systemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderRadius: UI.radius.card,
    padding: 14,
    marginBottom: 14,
  },
  splitThumb: {
    width: 56,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  splitHalf: { flex: 1, padding: 4, justifyContent: 'center' },
  splitCard: { borderRadius: 4, padding: 4, gap: 3 },
  splitLine: { height: 3, borderRadius: 2, opacity: 0.75 },
  systemTitle: { fontSize: 15, fontWeight: '600' },

  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  themeTile: {
    width: '48.2%',
    borderRadius: UI.radius.card,
    overflow: 'hidden',
  },
  miniCanvas: {
    padding: 9,
    paddingBottom: 8,
    gap: 6,
    position: 'relative',
  },
  miniHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 1,
  },
  miniBrand: { fontSize: 10, fontWeight: '700', letterSpacing: -0.2 },
  miniSearchPill: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniPostCard: {
    borderRadius: 9,
    borderWidth: 0.5,
    padding: 8,
    gap: 5,
  },
  miniPostText: { fontSize: 8.5, lineHeight: 12, fontWeight: '400' },
  miniTagRow: { flexDirection: 'row', gap: 4 },
  miniTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 999,
  },
  miniTagDot: { width: 4, height: 4, borderRadius: 2 },
  miniTagText: { fontSize: 7.5, fontWeight: '500' },
  miniTime: { fontSize: 7 },
  miniPostCardSecondary: {
    borderRadius: 8,
    borderWidth: 0.5,
    paddingHorizontal: 8,
    paddingVertical: 6,
    opacity: 0.85,
  },
  miniPostTextSub: { fontSize: 7.5, lineHeight: 10 },
  miniFab: {
    position: 'absolute',
    right: 10,
    bottom: 26,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniTabBar: {
    marginTop: 2,
    height: 18,
    borderRadius: 999,
    borderWidth: 0.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 8,
  },
  miniTabActive: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  miniTabDot: { width: 5, height: 5, borderRadius: 2.5 },

  tileFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 11,
    paddingVertical: 10,
    borderTopWidth: 0.5,
  },
  tileNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 },
  themeAccentDot: { width: 8, height: 8, borderRadius: 4 },
  tileName: { fontSize: 13.5, fontWeight: '600' },
  radioRing: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5 },
  radioRingSmall: { width: 17, height: 17, borderRadius: 8.5, borderWidth: 1.5 },
});
