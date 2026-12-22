import { useGlassPreferences } from '../theme/GlassPreferences';
import { UI } from '../theme/materials';
import GlassSurface from '../components/GlassSurface';
import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, PanResponder, StyleSheet, Text, TextInput, Modal, TouchableOpacity, View, KeyboardAvoidingView, ScrollView, Platform, Keyboard } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';
import { bbtalkApi } from '../services/api/bbtalkApi';
import { historyIsLocked, recordHistoryActivity } from '../services/historyPrivacy';
import { getSession, isCurrentSession } from '../services/session';
import { readCalendarCache, writeCalendarCache } from '../services/calendarCache';
import CalendarDayRecords from '../components/CalendarDayRecords';
import MemoryReviewCard from '../components/MemoryReviewCard';
import { onRecordsChanged } from '../services/recordChanges';
import { hapticSelection } from '../utils/haptics';

function pickDefaultDate(counts: Record<string, number>, year: number, monthIndex: number): string | null {
  const recorded = Object.keys(counts).filter(k => (counts[k] ?? 0) > 0).sort();
  if (recorded.length === 0) return null;
  const now = new Date();
  if (now.getFullYear() === year && now.getMonth() === monthIndex) {
    const todayKey = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    if ((counts[todayKey] ?? 0) > 0) return todayKey;
  }
  return recorded[recorded.length - 1] ?? null;
}

function buildWeeks(targetYear: number, targetMonthIndex: number): Array<Array<number | null>> {
  const firstDay = new Date(targetYear, targetMonthIndex, 1).getDay();
  const daysInMonth = new Date(targetYear, targetMonthIndex + 1, 0).getDate();
  const days: Array<number | null> = [
    ...Array.from({ length: firstDay }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  return Array.from({ length: Math.ceil(days.length / 7) }, (_, index) =>
    Array.from({ length: 7 }, (_, column) => days[index * 7 + column] ?? null));
}

function heatLevel(count: number): 0 | 1 | 2 | 3 {
  if (count <= 0) return 0;
  if (count <= 2) return 1;
  if (count <= 5) return 2;
  return 3;
}

export default function CalendarScreen({ selectedDate: initialDate = null, onSelectDate }: {
  selectedDate?: string | null; onSelectDate?: (date: string) => void;
} = {}) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const c = theme.colors;
  const { reduceMotion } = useGlassPreferences();
  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [pickerYear, setPickerYear] = useState(String(new Date().getFullYear()));
  const [cachedMonth, setCachedMonth] = useState(false);
  const [month, setMonth] = useState(() => {
    const today = new Date();
    return new Date(today.getFullYear(), today.getMonth(), 1);
  });
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  React.useEffect(() => onRecordsChanged(() => setRetry(value => value + 1)), []);
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    setError(false);
    setCounts({});
    setCachedMonth(false);
    const session = getSession();
    const name = `month:${year}-${monthIndex + 1}`;
    const valid = () => active && isCurrentSession(session) && !historyIsLocked();
    void (async () => {
      const cached = await readCalendarCache<Record<string, number>>(name, session);
      if (valid() && cached) {
        setCounts(cached); setCachedMonth(true);
        const fallback = pickDefaultDate(cached, year, monthIndex);
        if (fallback) setSelectedDate(prev => prev ?? fallback);
      }
      try {
        const data = await bbtalkApi.getDateCounts({ year, month: monthIndex + 1 });
        if (valid()) {
          const next = Object.fromEntries(data.map(day => [day.date, day.count]));
          setCounts(next); setCachedMonth(false);
          const fallback = pickDefaultDate(next, year, monthIndex);
          if (fallback) setSelectedDate(prev => (prev && (next[prev] ?? 0) > 0) ? prev : prev ?? fallback);
          await writeCalendarCache(name, next, session).catch(() => {});
        }
      } catch { if (active) setError(true); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [year, monthIndex, retry]));

  const weeks = useMemo(() => buildWeeks(year, monthIndex), [year, monthIndex]);
  const prevMonthDate = useMemo(() => new Date(year, monthIndex - 1, 1), [year, monthIndex]);
  const nextMonthDate = useMemo(() => new Date(year, monthIndex + 1, 1), [year, monthIndex]);
  const prevWeeks = useMemo(() => buildWeeks(prevMonthDate.getFullYear(), prevMonthDate.getMonth()), [prevMonthDate]);
  const nextWeeks = useMemo(() => buildWeeks(nextMonthDate.getFullYear(), nextMonthDate.getMonth()), [nextMonthDate]);
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  const today = new Date();
  const isCurrentMonth = year === today.getFullYear() && monthIndex === today.getMonth();
  const dark = theme.key === 'dark';
  const [gridWidth, setGridWidth] = useState(340);
  const gridWidthRef = useRef(gridWidth);
  gridWidthRef.current = gridWidth;
  const slideX = useRef(new Animated.Value(0)).current;
  const animatingRef = useRef(false);
  const reduceMotionRef = useRef(reduceMotion);
  reduceMotionRef.current = reduceMotion;

  useLayoutEffect(() => {
    slideX.setValue(0);
    animatingRef.current = false;
  }, [year, monthIndex, slideX]);

  const chooseMonth = useCallback((value: Date) => {
    hapticSelection();
    slideX.setValue(0);
    setMonth(value);
    setSelectedDate(null);
  }, [slideX]);

  const moveMonth = useCallback((offset: number) => {
    const target = new Date(year, monthIndex + offset, 1);
    if (reduceMotionRef.current) {
      chooseMonth(target);
      return;
    }
    if (animatingRef.current) return;
    animatingRef.current = true;
    hapticSelection();
    const toValue = offset > 0 ? -gridWidthRef.current : gridWidthRef.current;
    Animated.timing(slideX, {
      toValue,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => {
      setMonth(target);
      setSelectedDate(null);
    });
  }, [chooseMonth, slideX, year, monthIndex]);

  const moveMonthRef = useRef(moveMonth);
  moveMonthRef.current = moveMonth;

  const panResponder = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_evt, g) => !animatingRef.current && Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy) * 1.1,
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_evt, g) => {
      if (animatingRef.current) return;
      const maxDrag = gridWidthRef.current;
      slideX.setValue(Math.max(-maxDrag, Math.min(maxDrag, g.dx)));
    },
    onPanResponderRelease: (_evt, g) => {
      if (animatingRef.current) return;
      const threshold = Math.min(56, gridWidthRef.current * 0.16);
      if (g.dx < -threshold || g.vx < -0.25) {
        moveMonthRef.current(1);
      } else if (g.dx > threshold || g.vx > 0.25) {
        moveMonthRef.current(-1);
      } else {
        Animated.spring(slideX, { toValue: 0, tension: 120, friction: 14, useNativeDriver: true }).start();
      }
    },
    onPanResponderTerminate: () => {
      if (!animatingRef.current) {
        Animated.spring(slideX, { toValue: 0, tension: 120, friction: 14, useNativeDriver: true }).start();
      }
    },
  })).current;

  const renderPreviewMonth = (monthWeeks: Array<Array<number | null>>, previewYear: number, previewMonth: number) => (
    <View
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: gridWidth }}
    >
      {monthWeeks.map((week, weekIndex) => (
        <View key={weekIndex} style={styles.grid}>
          {week.map((day, index) => {
            if (day === null) return <View key={`empty-${index}`} style={styles.cell} />;
            const isToday = today.getFullYear() === previewYear && today.getMonth() === previewMonth && today.getDate() === day;
            return (
              <View key={day} style={styles.cell}>
                <View style={[styles.day, isToday && { backgroundColor: c.primaryLight }]}>
                  <Text style={[styles.dayText, { color: isToday ? c.primary : c.textTertiary, fontWeight: isToday ? '600' : '400' }]}>{day}</Text>
                  <View style={styles.dotSlot} />
                </View>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );

  return (
    <View style={{ flex: 1, paddingTop: insets.top, backgroundColor: c.background }} onTouchStart={recordHistoryActivity}>
    <CalendarDayRecords date={selectedDate} contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + UI.tabBarClearance + 24 }]} header={<>
      <View
        style={[
          styles.calendar,
          {
            backgroundColor: c.surface,
            borderColor: dark ? 'rgba(255,255,255,0.06)' : 'rgba(17,24,39,0.05)',
            shadowOpacity: dark ? 0 : 0.04,
            elevation: dark ? 0 : 1,
          },
        ]}
        {...panResponder.panHandlers}
      >
        <View style={styles.monthRow}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="选择年月" style={styles.monthPicker} onPress={() => { setPickerYear(String(year)); setPickerVisible(true); }}>
            <Text style={[styles.monthTitle, { color: c.text }]}>{year}年{monthIndex + 1}月</Text>
            <Ionicons name="chevron-down" size={14} color={c.textSecondary} />
          </TouchableOpacity>
          <View style={{ flexDirection: 'row' }}>
            <TouchableOpacity style={styles.monthButton} accessibilityRole="button" accessibilityLabel="上个月" onPress={() => moveMonth(-1)}><Ionicons name="chevron-back" size={20} color={c.primary} /></TouchableOpacity>
            <TouchableOpacity style={styles.monthButton} accessibilityRole="button" accessibilityLabel="下个月" onPress={() => moveMonth(1)}><Ionicons name="chevron-forward" size={20} color={c.primary} /></TouchableOpacity>
          </View>
        </View>
        <View style={styles.grid}>
          {['日', '一', '二', '三', '四', '五', '六'].map(day => (
            <View key={day} style={styles.weekday}><Text style={[styles.weekdayText, { color: c.textTertiary }]}>{day}</Text></View>
          ))}
        </View>
        <View
          style={styles.gridClip}
          onLayout={e => {
            const w = e.nativeEvent.layout.width;
            if (w > 0 && Math.abs(w - gridWidth) > 1) setGridWidth(w);
          }}
        >
          <Animated.View
            style={{
              flexDirection: 'row',
              width: gridWidth * 3,
              marginLeft: -gridWidth,
              transform: [{ translateX: slideX }],
            }}
          >
            {renderPreviewMonth(prevWeeks, prevMonthDate.getFullYear(), prevMonthDate.getMonth())}
            <View style={{ width: gridWidth }}>
              {weeks.map((week, weekIndex) => <View key={weekIndex} style={styles.grid}>
                {week.map((day, index) => {
                  if (day === null) return <View key={`empty-${index}`} style={styles.cell} />;
                  const key = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                  const count = counts[key] || 0;
                  const level = heatLevel(count);
                  const selected = selectedDate === key;
                  const isToday = today.getFullYear() === year && today.getMonth() === monthIndex && today.getDate() === day;
                  const heatBg = level === 1
                    ? c.primary + (dark ? '1E' : '12')
                    : level === 2
                      ? c.primary + (dark ? '36' : '22')
                      : level === 3
                        ? c.primary + (dark ? '52' : '38')
                        : undefined;
                  const dotSize = level === 3 ? 5 : 4;
                  return (
                    <View key={key} style={styles.cell}>
                      <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${key}，${count}条记录`}
                        accessibilityState={{ selected, disabled: count === 0 || (!cachedMonth && (loading || error)) }}
                        disabled={count === 0 || (!cachedMonth && (loading || error))}
                        hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                        onPress={() => {
                          if (historyIsLocked()) return;
                          hapticSelection();
                          setSelectedDate(key);
                          onSelectDate?.(key);
                        }}
                        style={[
                          styles.day,
                          !isToday && !selected && heatBg ? { backgroundColor: heatBg } : null,
                          isToday && { backgroundColor: c.primaryLight },
                          selected && { backgroundColor: c.primary },
                        ]}>
                        <Text style={[
                          styles.dayText,
                          {
                            color: selected ? '#fff' : (isToday || level === 3) ? c.primary : count > 0 ? c.text : c.textTertiary,
                            fontWeight: count > 0 || isToday || selected ? '600' : '400',
                          },
                        ]}>{day}</Text>
                        <View style={styles.dotSlot}>
                          {level > 0 && (
                            <View
                              style={{
                                width: dotSize,
                                height: dotSize,
                                borderRadius: dotSize / 2,
                                backgroundColor: selected ? 'rgba(255,255,255,0.92)' : c.primary,
                                opacity: selected ? 1 : level === 1 ? 0.6 : 1,
                              }}
                            />
                          )}
                        </View>
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </View>)}
            </View>
            {renderPreviewMonth(nextWeeks, nextMonthDate.getFullYear(), nextMonthDate.getMonth())}
          </Animated.View>
        </View>
        {loading ? <ActivityIndicator color={c.primary} style={styles.status} /> : error ? (
          <TouchableOpacity accessibilityRole="button" style={styles.status} onPress={() => setRetry(value => value + 1)}>
            <Text style={{ color: c.primary }}>加载失败，点击重试</Text>
          </TouchableOpacity>
        ) : <Text style={[styles.statusText, { color: c.textSecondary }]}>
          {total > 0 ? `本月记录了 ${Object.keys(counts).length} 天，共 ${total} 条碎碎念` : '这个月还没有记录，试试其他月份。'}
        </Text>}
      </View>
      {cachedMonth && <Text style={[styles.hint, { color: c.textSecondary }]}>正在显示本机日历缓存{loading ? '，更新中…' : ''}</Text>}
      {!isCurrentMonth && <TouchableOpacity accessibilityRole="button" style={styles.todayButton}
        onPress={() => chooseMonth(new Date(today.getFullYear(), today.getMonth(), 1))}>
        <Text style={{ color: c.primary, fontWeight: '600' }}>回到本月</Text>
      </TouchableOpacity>}
      {!selectedDate && <Text style={[styles.hint, { color: c.textSecondary }]}>点击日期，回看当天的记录</Text>}
      <MemoryReviewCard refreshKey={retry} />
      <Modal visible={pickerVisible} transparent animationType={reduceMotion ? "none" : "fade"} onRequestClose={() => setPickerVisible(false)}>
        <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.overlay }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }}>
          <GlassSurface theme={theme} radius={UI.radius.sheet} elevated accessibilityViewIsModal style={{ borderRadius: UI.radius.sheet, padding: 20, maxWidth: 420, width: '100%', alignSelf: 'center' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ color: c.text, fontSize: 18, fontWeight: '600', flexShrink: 1 }}>选择年月</Text>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="收起年份键盘" onPress={Keyboard.dismiss} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="keypad-outline" size={20} color={c.textSecondary} /></TouchableOpacity>
            </View>
            <TextInput accessibilityLabel="年份" keyboardType="number-pad" maxLength={4} value={pickerYear} onChangeText={setPickerYear}
              style={{ color: c.text, fontSize: 20, minHeight: UI.touch, borderWidth: 1, borderColor: c.border, borderRadius: UI.radius.field, paddingHorizontal: 12, marginVertical: 12 }} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{Array.from({ length: 12 }, (_, i) => <TouchableOpacity key={i} accessibilityRole="button" accessibilityLabel={`选择${i + 1}月`}
              disabled={!/^\d{4}$/.test(pickerYear) || Number(pickerYear) < 1900 || Number(pickerYear) > 9999}
              style={{ width: '25%', minHeight: 48, alignItems: 'center', justifyContent: 'center' }}
              onPress={() => { chooseMonth(new Date(Number(pickerYear), i, 1)); setPickerVisible(false); }}><Text style={{ color: c.primary }}>{i + 1}月</Text></TouchableOpacity>)}</View>
            <TouchableOpacity accessibilityRole="button" onPress={() => setPickerVisible(false)} style={{ minHeight: 48, justifyContent: 'center', alignItems: 'center' }}><Text style={{ color: c.textSecondary }}>取消</Text></TouchableOpacity>
          </GlassSurface>
        </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </>} />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 32, width: '100%', maxWidth: 600, alignSelf: 'center' },
  calendar: {
    borderRadius: UI.radius.card,
    paddingHorizontal: 12,
    paddingTop: 10,
    borderWidth: StyleSheet.hairlineWidth ?? 0.5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 6,
  },
  monthPicker: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 6, marginBottom: 4 },
  monthTitle: { fontSize: 18, fontWeight: '700' },
  monthButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  gridClip: { overflow: 'hidden' },
  grid: { flexDirection: 'row' },
  weekday: { flex: 1, minHeight: 28, alignItems: 'center', justifyContent: 'center' },
  weekdayText: { fontSize: 12, fontWeight: '500' },
  cell: { flex: 1, minWidth: 0, height: 46, alignItems: 'center', justifyContent: 'center' },
  day: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  dayText: { fontSize: 15, lineHeight: 18 },
  dotSlot: { height: 6, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  status: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  statusText: { textAlign: 'center', fontSize: 12, lineHeight: 20, paddingVertical: 14 },
  todayButton: { minHeight: 48, alignSelf: 'center', justifyContent: 'center', paddingHorizontal: 24, marginTop: 12 },
  hint: { textAlign: 'center', fontSize: 13, lineHeight: 22, marginTop: 20 },
});
