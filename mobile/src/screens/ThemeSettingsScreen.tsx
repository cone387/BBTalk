import { UI } from '../theme/materials';
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, THEMES } from '../theme/ThemeContext';
import { hapticSelection } from '../utils/haptics';

export default function ThemeSettingsScreen() {
  const { theme, setThemeKey, themePreference } = useTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const systemActive = themePreference === 'system';

  return (
    <View style={[styles.container, { backgroundColor: c.background }]}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
        {/* 实时主题效果预览 */}
        <View style={[styles.livePreviewWrap, { backgroundColor: c.cardBg, borderColor: c.borderLight }]}>
          <View style={[styles.livePreviewHeader, { backgroundColor: c.headerBg, borderBottomColor: c.borderLight }]}>
            <Text style={[styles.livePreviewBrand, { color: c.text }]}>BBTalk · 效果预览</Text>
            <View style={[styles.livePreviewBadge, { backgroundColor: c.primaryLight }]}>
              <Text style={[styles.livePreviewBadgeText, { color: c.primary }]}>{theme.name}</Text>
            </View>
          </View>
          <View style={[styles.livePreviewBody, { backgroundColor: c.background }]}>
            <View style={[styles.livePreviewCard, { backgroundColor: c.cardBg, borderColor: c.borderLight }]}>
              <Text style={[styles.livePreviewText, { color: c.text }]}>
                今天傍晚的风很温柔，随手记下这一刻的想法。
              </Text>
              <View style={styles.livePreviewTags}>
                <View style={[styles.livePreviewTag, { backgroundColor: c.primaryLight }]}>
                  <View style={[styles.livePreviewDot, { backgroundColor: c.primary }]} />
                  <Text style={[styles.livePreviewTagText, { color: c.primary }]}>日常碎片</Text>
                </View>
                <View style={[styles.livePreviewTag, { backgroundColor: c.surfaceSecondary }]}>
                  <View style={[styles.livePreviewDot, { backgroundColor: c.accent }]} />
                  <Text style={[styles.livePreviewTagText, { color: c.textSecondary }]}>灵感</Text>
                </View>
              </View>
              <View style={styles.livePreviewFooter}>
                <Text style={[styles.livePreviewTime, { color: c.textTertiary }]}>刚刚</Text>
                <View style={[styles.livePreviewFab, { backgroundColor: c.primary }]}>
                  <Ionicons name="add" size={16} color="#fff" />
                </View>
              </View>
            </View>
          </View>
        </View>

        <Text style={[styles.hint, { color: c.textSecondary }]}>选择你喜欢的主题风格</Text>
        <TouchableOpacity
          accessibilityRole="radio"
          accessibilityLabel="跟随系统"
          accessibilityState={{ selected: systemActive }}
          onPress={() => { hapticSelection(); setThemeKey('system'); }}
          style={[
            styles.card,
            {
              backgroundColor: c.cardBg,
              borderColor: systemActive ? c.primary : c.borderLight,
              borderWidth: systemActive ? 2 : 1,
              minHeight: 60,
            },
          ]}
        >
          <View style={styles.row}>
            <View style={[styles.systemIconWrap, { backgroundColor: c.primaryLight }]}>
              <Ionicons name="phone-portrait-outline" size={22} color={c.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.name, { color: c.text, marginBottom: 2 }]}>跟随系统</Text>
              <Text style={{ color: c.textSecondary, fontSize: 13 }}>随设备自动切换浅色与深色</Text>
              {systemActive && <Text style={{ color: c.primary, fontSize: 12, marginTop: 3 }}>当前生效：{theme.name}</Text>}
            </View>
            {systemActive && <Ionicons name="checkmark-circle" size={24} color={c.primary} />}
          </View>
        </TouchableOpacity>
        {THEMES.map(t => {
          const active = t.key === themePreference;
          return (
            <TouchableOpacity
              key={t.key}
              style={[styles.card, { backgroundColor: c.cardBg, borderColor: active ? t.colors.primary : c.borderLight, borderWidth: active ? 2 : 1 }]}
              onPress={() => { hapticSelection(); setThemeKey(t.key); }}
              activeOpacity={0.7}
              accessibilityRole="radio"
              accessibilityLabel={`${t.name}主题`}
              accessibilityState={{ selected: active }}
            >
              <View style={styles.row}>
                <View style={[styles.preview, { borderColor: c.border }]}>
                  <View style={[styles.previewBar, { backgroundColor: t.colors.headerBg, borderColor: t.colors.border }]} />
                  <View style={[styles.previewBody, { backgroundColor: t.colors.background }]}>
                    <View style={[styles.previewCard, { backgroundColor: t.colors.cardBg }]} />
                    <View style={[styles.previewFab, { backgroundColor: t.colors.primary }]} />
                  </View>
                </View>
                <View style={styles.info}>
                  <Text style={[styles.name, { color: c.text }]}>{t.name}</Text>
                  <View style={styles.colorRow}>
                    {[t.colors.primary, t.colors.accent, t.colors.background, t.colors.text].map((color, i) => (
                      <View key={i} style={[styles.colorDot, { backgroundColor: color, borderColor: c.border }]} />
                    ))}
                  </View>
                </View>
                {active && <Ionicons name="checkmark-circle" size={24} color={t.colors.primary} />}
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, width: '100%', maxWidth: 760, alignSelf: 'center' },
  hint: { fontSize: 13, marginBottom: 12 },
  card: { borderRadius: UI.radius.card, padding: 14, marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  systemIconWrap: { width: 44, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  preview: { width: 60, height: 80, borderRadius: 8, overflow: 'hidden', borderWidth: 1 },
  previewBar: { height: 14, borderBottomWidth: 0.5 },
  previewBody: { flex: 1, padding: 4, justifyContent: 'space-between' },
  previewCard: { height: 20, borderRadius: 3, marginBottom: 2 },
  previewFab: { width: 14, height: 14, borderRadius: 7, alignSelf: 'flex-end' },
  info: { flex: 1 },
  name: { fontSize: 16, fontWeight: '600', marginBottom: 6 },
  colorRow: { flexDirection: 'row', gap: 6 },
  colorDot: { width: 18, height: 18, borderRadius: 9, borderWidth: 1 },
  livePreviewWrap: { borderRadius: UI.radius.card, borderWidth: 1, overflow: 'hidden', marginBottom: 16 },
  livePreviewHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 0.5,
  },
  livePreviewBrand: { fontSize: 13, fontWeight: '600' },
  livePreviewBadge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: UI.radius.pill },
  livePreviewBadgeText: { fontSize: 11, fontWeight: '600' },
  livePreviewBody: { padding: 12 },
  livePreviewCard: { borderRadius: 14, borderWidth: 1, padding: 14, gap: 10 },
  livePreviewText: { fontSize: 14, lineHeight: 21 },
  livePreviewTags: { flexDirection: 'row', gap: 8 },
  livePreviewTag: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: UI.radius.pill },
  livePreviewDot: { width: 6, height: 6, borderRadius: 3 },
  livePreviewTagText: { fontSize: 11, fontWeight: '500' },
  livePreviewFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  livePreviewTime: { fontSize: 11 },
  livePreviewFab: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
