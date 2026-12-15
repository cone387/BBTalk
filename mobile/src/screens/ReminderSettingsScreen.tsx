import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';
import { UI } from '../theme/materials';
import { applySettings, loadSettings, ReminderSettings } from '../services/reminders';
import { hapticSelection } from '../utils/haptics';

const TIME_PRESETS = [
  { label: '08:00 – 20:00', start: 8 * 60, end: 20 * 60 },
  { label: '09:00 – 21:00', start: 9 * 60, end: 21 * 60 },
  { label: '10:00 – 22:00', start: 10 * 60, end: 22 * 60 },
] as const;

function timeLabel(mins: number) {
  return [Math.floor(mins / 60), mins % 60].map(value => String(value).padStart(2, '0')).join(':');
}

function parseMinutes(value: string) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$|^24:00$/.test(value)) return NaN;
  const [h, m] = value.split(':').map(Number);
  return h * 60 + m;
}

function isValidSchedule(start: number, end: number, minimum: number, maximum: number) {
  return (
    Number.isFinite(start + end) &&
    Number.isInteger(minimum) &&
    Number.isInteger(maximum) &&
    minimum >= 1 &&
    maximum <= 8 &&
    minimum <= maximum &&
    end - start >= maximum * 30
  );
}

export default function ReminderSettingsScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const c = theme.colors;
  const [settings, setSettings] = useState<ReminderSettings | null>(null);
  const [startText, setStartText] = useState('09:00');
  const [endText, setEndText] = useState('21:00');
  const [minimum, setMinimum] = useState(1);
  const [maximum, setMaximum] = useState(3);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  const serverRef = useRef<ReminderSettings | null>(null);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    let active = true;
    setLoading(true);
    setError('');
    loadSettings()
      .then(s => {
        if (!active) return;
        serverRef.current = s;
        setSettings(s);
        setStartText(timeLabel(s.start));
        setEndText(timeLabel(s.end));
        setMinimum(s.minimum);
        setMaximum(s.maximum);
      })
      .catch(e => {
        if (active) {
          setError(e instanceof Error ? e.message : '读取提醒设置失败');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      aliveRef.current = false;
    };
  }, [attempt]);

  const parsedStart = parseMinutes(startText);
  const parsedEnd = parseMinutes(endText);
  const effectiveTimezone = settings?.receiver
    ? settings.timezone
    : Intl.DateTimeFormat().resolvedOptions().timeZone;

  const commitChange = (
    patch: Partial<Pick<ReminderSettings, 'enabled' | 'start' | 'end' | 'minimum' | 'maximum'>>,
    receiveHere = false,
  ) => {
    if (!settings) return;
    const nextStart = patch.start ?? (Number.isFinite(parsedStart) ? parsedStart : settings.start);
    const nextEnd = patch.end ?? (Number.isFinite(parsedEnd) ? parsedEnd : settings.end);
    const nextMin = patch.minimum ?? minimum;
    const nextMax = patch.maximum ?? maximum;
    const nextEnabled = patch.enabled ?? settings.enabled;

    if (!isValidSchedule(nextStart, nextEnd, nextMin, nextMax)) {
      setError('请填写有效的 HH:mm 时段和 1–8 次范围，每次至少留出 30 分钟。');
      return;
    }

    hapticSelection();
    setError('');
    setSettings(prev =>
      prev
        ? { ...prev, enabled: nextEnabled, start: nextStart, end: nextEnd, minimum: nextMin, maximum: nextMax }
        : prev,
    );
    setStartText(timeLabel(nextStart));
    setEndText(timeLabel(nextEnd));
    setMinimum(nextMin);
    setMaximum(nextMax);

    const task = saveQueueRef.current.then(async () => {
      const base = serverRef.current;
      if (!base || !aliveRef.current) return;
      const shouldReceive = receiveHere || (nextEnabled && !base.receiver);
      try {
        const saved = await applySettings(
          {
            ...base,
            enabled: nextEnabled,
            start: nextStart,
            end: nextEnd,
            minimum: nextMin,
            maximum: nextMax,
          },
          shouldReceive,
        );
        if (!aliveRef.current) return;
        serverRef.current = saved;
        setSettings(saved);
        setStartText(timeLabel(saved.start));
        setEndText(timeLabel(saved.end));
        setMinimum(saved.minimum);
        setMaximum(saved.maximum);
        setError('');
      } catch (err) {
        if (!aliveRef.current) return;
        const prev = serverRef.current;
        if (prev) {
          setSettings(prev);
          setStartText(timeLabel(prev.start));
          setEndText(timeLabel(prev.end));
          setMinimum(prev.minimum);
          setMaximum(prev.maximum);
        }
        setError(err instanceof Error ? err.message : '保存失败，请重试');
      }
    });
    saveQueueRef.current = task.catch(() => {});
  };

  const shiftTime = (which: 'start' | 'end', delta: number) => {
    const base = which === 'start' ? parsedStart : parsedEnd;
    const current = Number.isFinite(base) ? base : which === 'start' ? 9 * 60 : 21 * 60;
    const next = Math.max(0, Math.min(24 * 60, current + delta));
    commitChange(which === 'start' ? { start: next } : { end: next });
  };

  const adjustMinimum = (delta: number) => {
    const nextMin = Math.max(1, Math.min(8, minimum + delta));
    const nextMax = nextMin > maximum ? nextMin : maximum;
    commitChange({ minimum: nextMin, maximum: nextMax });
  };

  const adjustMaximum = (delta: number) => {
    const nextMax = Math.max(1, Math.min(8, maximum + delta));
    const nextMin = nextMax < minimum ? nextMax : minimum;
    commitChange({ minimum: nextMin, maximum: nextMax });
  };

  const controlsDimmed = Boolean(settings && !settings.enabled);
  const deliveryBlocked = settings?.delivery_enabled === false && !settings.enabled;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: c.background }]}
      contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 28, gap: 14, width: '100%', maxWidth: 760, alignSelf: 'center' }}
      keyboardShouldPersistTaps="handled"
    >
      {loading && !settings && (
        <View style={[styles.card, styles.loadingBox, { backgroundColor: c.cardBg }]}>
          <ActivityIndicator color={c.primary} />
          <Text style={[styles.hintText, { color: c.textSecondary, marginTop: 10 }]}>正在读取提醒设置…</Text>
        </View>
      )}

      {settings && (
        <>
          <Text style={[styles.intro, { color: c.textSecondary }]}>
            在设定时段内随机推送，温柔提醒记录灵感
          </Text>
          {/* 顶部总开关 */}
          <View style={[styles.card, { backgroundColor: c.cardBg }]}>
            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: c.text }]}>开启每日提醒</Text>
                <Text style={[styles.rowHint, { color: c.textTertiary }]}>
                  时段结束后仍未记录时，每 10 分钟提醒一次，直到记下今天第一条
                </Text>
              </View>
              <Switch
                style={{ flexShrink: 0 }}
                accessibilityLabel="记录提醒开关"
                value={settings.enabled}
                disabled={deliveryBlocked}
                onValueChange={enabled => {
                  commitChange({ enabled }, enabled && !settings.receiver);
                }}
                trackColor={{ false: c.border, true: c.primary }}
                thumbColor="#fff"
              />
            </View>

            {settings.delivery_enabled === false && (
              <View style={[styles.banner, { backgroundColor: c.surfaceSecondary, borderColor: c.borderLight }]}>
                <Ionicons name="information-circle-outline" size={18} color={c.textSecondary} />
                <Text style={[styles.bannerText, { color: c.textSecondary }]}>
                  服务端尚未开启推送，请联系服务管理员。
                </Text>
              </View>
            )}
          </View>

          {!!error && (
            <View
              style={[
                styles.feedbackBox,
                {
                  backgroundColor: c.cardBg,
                  borderColor: c.danger,
                },
              ]}
            >
              <Ionicons name="alert-circle-outline" size={18} color={c.danger} />
              <Text accessibilityLiveRegion="polite" style={[styles.feedbackText, { color: c.danger }]}>
                {error}
              </Text>
            </View>
          )}

          {error.includes('系统设置') && (
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => {
                void Linking.openSettings();
              }}
              style={[styles.secondaryBtn, { borderColor: c.primary, backgroundColor: c.cardBg }]}
            >
              <Text style={[styles.secondaryBtnText, { color: c.primary }]}>打开系统设置</Text>
            </TouchableOpacity>
          )}

          {/* 提醒时段卡片 */}
          <View
            style={[styles.card, { backgroundColor: c.cardBg }, controlsDimmed && styles.dimmed]}
            pointerEvents={controlsDimmed ? 'none' : 'auto'}
          >
            <View style={styles.sectionHeader}>
              <Ionicons name="time-outline" size={16} color={c.primary} />
              <Text style={[styles.sectionTitle, { color: c.text }]}>提醒时段</Text>
            </View>

            <View style={styles.presetRow}>
              {TIME_PRESETS.map(preset => {
                const active = parsedStart === preset.start && parsedEnd === preset.end;
                return (
                  <TouchableOpacity
                    key={preset.label}
                    accessibilityRole="button"
                    accessibilityLabel={`预设时段 ${preset.label}`}
                    onPress={() => {
                      commitChange({ start: preset.start, end: preset.end });
                    }}
                    style={[
                      styles.presetChip,
                      {
                        backgroundColor: active ? c.primary : c.surfaceSecondary,
                        borderColor: active ? c.primary : c.borderLight,
                      },
                    ]}
                  >
                    <Text style={[styles.presetText, { color: active ? '#fff' : c.textSecondary }]}>
                      {preset.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={[styles.divider, { backgroundColor: c.borderLight }]} />

            {[
              { key: 'start' as const, label: '开始时间', value: startText, setter: setStartText },
              { key: 'end' as const, label: '结束时间', value: endText, setter: setEndText },
            ].map((row, idx) => (
              <React.Fragment key={row.key}>
                {idx > 0 && <View style={[styles.divider, { backgroundColor: c.borderLight }]} />}
                <View style={styles.controlRow}>
                  <Text style={[styles.rowTitle, { color: c.text }]}>{row.label}</Text>
                  <View style={styles.stepperGroup}>
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={`${row.label}减少30分钟`}
                      onPress={() => shiftTime(row.key, -30)}
                      style={[styles.stepBtn, { backgroundColor: c.surfaceSecondary }]}
                    >
                      <Ionicons name="remove" size={16} color={c.text} />
                    </TouchableOpacity>
                    <TextInput
                      accessibilityLabel={row.label}
                      value={row.value}
                      keyboardType="numbers-and-punctuation"
                      maxLength={5}
                      onChangeText={text => {
                        row.setter(text);
                        setError('');
                      }}
                      onBlur={() => {
                        const mins = parseMinutes(row.value);
                        if (Number.isFinite(mins)) {
                          commitChange(row.key === 'start' ? { start: mins } : { end: mins });
                        } else {
                          setError('请填写有效的 HH:mm 时段和 1–8 次范围，每次至少留出 30 分钟。');
                        }
                      }}
                      onSubmitEditing={() => {
                        const mins = parseMinutes(row.value);
                        if (Number.isFinite(mins)) {
                          commitChange(row.key === 'start' ? { start: mins } : { end: mins });
                        }
                      }}
                      style={[
                        styles.timeInput,
                        { color: c.text, backgroundColor: c.surfaceSecondary, borderColor: c.borderLight },
                      ]}
                    />
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={`${row.label}增加30分钟`}
                      onPress={() => shiftTime(row.key, 30)}
                      style={[styles.stepBtn, { backgroundColor: c.surfaceSecondary }]}
                    >
                      <Ionicons name="add" size={16} color={c.text} />
                    </TouchableOpacity>
                  </View>
                </View>
              </React.Fragment>
            ))}
          </View>

          {/* 每日次数卡片 */}
          <View
            style={[styles.card, { backgroundColor: c.cardBg }, controlsDimmed && styles.dimmed]}
            pointerEvents={controlsDimmed ? 'none' : 'auto'}
          >
            <View style={styles.sectionHeader}>
              <Ionicons name="repeat-outline" size={16} color={c.primary} />
              <Text style={[styles.sectionTitle, { color: c.text }]}>每日提醒次数</Text>
            </View>

            <View style={styles.controlRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: c.text }]}>最少次数</Text>
                <Text style={[styles.rowHint, { color: c.textTertiary }]}>每天至少提醒的次数（1–8）</Text>
              </View>
              <View style={styles.stepperGroup}>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="减少最少次数"
                  disabled={minimum <= 1}
                  onPress={() => adjustMinimum(-1)}
                  style={[styles.stepBtn, { backgroundColor: c.surfaceSecondary, opacity: minimum <= 1 ? 0.35 : 1 }]}
                >
                  <Ionicons name="remove" size={16} color={c.text} />
                </TouchableOpacity>
                <Text accessibilityLabel="最少次数数值" style={[styles.countValue, { color: c.text }]}>
                  {minimum} 次
                </Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="增加最少次数"
                  disabled={minimum >= 8}
                  onPress={() => adjustMinimum(1)}
                  style={[styles.stepBtn, { backgroundColor: c.surfaceSecondary, opacity: minimum >= 8 ? 0.35 : 1 }]}
                >
                  <Ionicons name="add" size={16} color={c.text} />
                </TouchableOpacity>
              </View>
            </View>

            <View style={[styles.divider, { backgroundColor: c.borderLight }]} />

            <View style={styles.controlRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: c.text }]}>最多次数</Text>
                <Text style={[styles.rowHint, { color: c.textTertiary }]}>每次提醒之间至少间隔 30 分钟</Text>
              </View>
              <View style={styles.stepperGroup}>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="减少最多次数"
                  disabled={maximum <= 1}
                  onPress={() => adjustMaximum(-1)}
                  style={[styles.stepBtn, { backgroundColor: c.surfaceSecondary, opacity: maximum <= 1 ? 0.35 : 1 }]}
                >
                  <Ionicons name="remove" size={16} color={c.text} />
                </TouchableOpacity>
                <Text accessibilityLabel="最多次数数值" style={[styles.countValue, { color: c.text }]}>
                  {maximum} 次
                </Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="增加最多次数"
                  disabled={maximum >= 8}
                  onPress={() => adjustMaximum(1)}
                  style={[styles.stepBtn, { backgroundColor: c.surfaceSecondary, opacity: maximum >= 8 ? 0.35 : 1 }]}
                >
                  <Ionicons name="add" size={16} color={c.text} />
                </TouchableOpacity>
              </View>
            </View>

            <View style={[styles.summaryBox, { backgroundColor: c.surfaceSecondary }]}>
              <Text style={[styles.summaryText, { color: c.textSecondary }]}>
                每天在 {startText || '--:--'} – {endText || '--:--'} 之间随机提醒{' '}
                {minimum === maximum ? `${minimum} 次` : `${minimum}–${maximum} 次`}
              </Text>
            </View>
          </View>

          {/* 接收设备与时区卡片 */}
          <View style={[styles.card, { backgroundColor: c.cardBg }]}>
            <View style={styles.infoRow}>
              <View style={styles.infoLabelGroup}>
                <Ionicons name="globe-outline" size={16} color={c.textSecondary} />
                <Text style={[styles.rowTitle, { color: c.text }]}>当前时区</Text>
              </View>
              <Text style={[styles.infoValue, { color: c.textSecondary }]}>{effectiveTimezone}</Text>
            </View>

            {settings.enabled && settings.receiver && (
              <>
                <View style={[styles.divider, { backgroundColor: c.borderLight }]} />
                <View style={styles.infoRow}>
                  <View style={styles.infoLabelGroup}>
                    <Ionicons name="phone-portrait-outline" size={16} color={c.textSecondary} />
                    <Text style={[styles.rowTitle, { color: c.text }]}>接收设备</Text>
                  </View>
                  {settings.thisDevice ? (
                    <View style={[styles.badge, { backgroundColor: c.primaryLight }]}>
                      <Text style={[styles.badgeText, { color: c.primary }]}>本机接收</Text>
                    </View>
                  ) : (
                    <Text style={[styles.infoValue, { color: c.danger }]}>其他设备接收中</Text>
                  )}
                </View>

                {!settings.thisDevice && (
                  <View style={{ paddingHorizontal: 16, paddingBottom: 14 }}>
                    <TouchableOpacity
                      accessibilityRole="button"
                      onPress={() => commitChange({}, true)}
                      style={[
                        styles.secondaryBtn,
                        {
                          borderColor: c.primary,
                          backgroundColor: 'transparent',
                        },
                      ]}
                    >
                      <Text style={[styles.secondaryBtnText, { color: c.primary }]}>
                        改为在本机接收
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
              </>
            )}
          </View>

          <Text style={[styles.autoSaveHint, { color: c.textTertiary }]}>修改后自动保存</Text>
        </>
      )}

      {!!error && (
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => setAttempt(a => a + 1)}
          style={[styles.secondaryBtn, { borderColor: c.border, backgroundColor: c.cardBg }]}
        >
          <Text style={[styles.secondaryBtnText, { color: c.textSecondary }]}>重新载入</Text>
        </TouchableOpacity>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  intro: { fontSize: 13, lineHeight: 20, marginHorizontal: 4 },
  card: { borderRadius: UI.radius.card, overflow: 'hidden' },
  loadingBox: { padding: 32, alignItems: 'center', justifyContent: 'center' },
  dimmed: { opacity: 0.45 },
  switchRow: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 14 },
  rowTitle: { fontSize: 15, fontWeight: '500' },
  rowHint: { fontSize: 12, marginTop: 3, lineHeight: 17 },
  hintText: { fontSize: 13 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 14,
    padding: 12,
    borderRadius: UI.radius.field,
    borderWidth: 1,
  },
  bannerText: { fontSize: 13, flex: 1, lineHeight: 18 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 6,
  },
  sectionTitle: { fontSize: 14, fontWeight: '600' },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: UI.radius.pill,
    borderWidth: 1,
  },
  presetText: { fontSize: 12, fontWeight: '500' },
  divider: { height: 0.5, marginHorizontal: 16 },
  controlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
    gap: 12,
  },
  stepperGroup: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepBtn: {
    width: 44,
    height: 44,
    borderRadius: UI.radius.field,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeInput: {
    minWidth: 74,
    height: 44,
    borderRadius: UI.radius.field,
    borderWidth: 1,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '600',
    paddingHorizontal: 8,
  },
  countValue: {
    minWidth: 46,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '600',
  },
  summaryBox: {
    marginHorizontal: 16,
    marginBottom: 14,
    marginTop: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: UI.radius.field,
  },
  summaryText: { fontSize: 12, lineHeight: 18 },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  infoLabelGroup: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  infoValue: { fontSize: 13 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: UI.radius.pill },
  badgeText: { fontSize: 12, fontWeight: '600' },
  secondaryBtn: {
    minHeight: UI.touch,
    borderRadius: UI.radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  secondaryBtnText: { fontSize: 14, fontWeight: '500' },
  feedbackBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: UI.radius.field,
    borderWidth: 1,
  },
  feedbackText: { flex: 1, fontSize: 13, lineHeight: 18 },
  autoSaveHint: { fontSize: 12, marginHorizontal: 4 },
});
