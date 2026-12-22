import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../theme/ThemeContext';
import { UI } from '../theme/materials';
import { bbtalkApi } from '../services/api/bbtalkApi';
import { historyIsLocked } from '../services/historyPrivacy';
import { getSession, isCurrentSession } from '../services/session';
import { hapticSelection } from '../utils/haptics';
import type { BBTalk } from '../types';

function formatShortDate(iso: string): string {
  try {
    const d = new Date(iso);
    return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
  } catch {
    return iso;
  }
}

function yearsAgo(iso: string): string {
  const diff = new Date().getFullYear() - new Date(iso).getFullYear();
  return diff > 0 ? `${diff} 年前` : '往年';
}

export default function MemoryReviewCard({ refreshKey = 0 }: { refreshKey?: number }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const navigation = useNavigation<any>();
  const [onThisDay, setOnThisDay] = useState<BBTalk[]>([]);
  const [randomItem, setRandomItem] = useState<BBTalk | null>(null);
  const [randomTotal, setRandomTotal] = useState(0);
  const [shuffling, setShuffling] = useState(false);

  useEffect(() => {
    let active = true;
    const session = getSession();
    const valid = () => active && isCurrentSession(session) && !historyIsLocked();

    if (typeof bbtalkApi.getOnThisDay === 'function') {
      void bbtalkApi.getOnThisDay().then(res => {
        if (valid()) setOnThisDay(res.items);
      }).catch(() => {});
    }
    if (typeof bbtalkApi.getRandomReview === 'function') {
      void bbtalkApi.getRandomReview().then(res => {
        if (valid()) {
          setRandomItem(res.items[0] ?? null);
          setRandomTotal(res.total);
        }
      }).catch(() => {});
    }
    return () => { active = false; };
  }, [refreshKey]);

  const handleShuffle = useCallback(async () => {
    if (shuffling || typeof bbtalkApi.getRandomReview !== 'function') return;
    hapticSelection();
    setShuffling(true);
    try {
      const res = await bbtalkApi.getRandomReview(randomItem?.id);
      setRandomItem(res.items[0] ?? null);
      setRandomTotal(res.total);
    } catch {
      // keep previous item
    } finally {
      setShuffling(false);
    }
  }, [randomItem?.id, shuffling]);

  if (onThisDay.length === 0 && !randomItem) {
    return null;
  }

  return (
    <View style={styles.wrap}>
      {onThisDay.length > 0 && (
        <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.borderLight }]}>
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Ionicons name="time-outline" size={16} color={c.primary} />
              <Text style={[styles.title, { color: c.text }]}>那年今日</Text>
            </View>
            <Text style={[styles.meta, { color: c.textSecondary }]}>{onThisDay.length} 条</Text>
          </View>
          {onThisDay.slice(0, 2).map(item => (
            <TouchableOpacity
              key={item.id}
              accessibilityRole="button"
              onPress={() => navigation.navigate('Compose', { editItem: item })}
              style={[styles.entry, { backgroundColor: c.background, borderColor: c.borderLight }]}
            >
              <View style={styles.entryHeader}>
                <Text style={[styles.badge, { color: c.primary }]}>{yearsAgo(item.createdAt)}</Text>
                <Text style={[styles.meta, { color: c.textTertiary }]}>{formatShortDate(item.createdAt)}</Text>
              </View>
              <Text numberOfLines={3} style={[styles.body, { color: c.text }]}>
                {item.content || '（无文字内容）'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {randomItem && (
        <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.borderLight }]}>
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Ionicons name="shuffle-outline" size={16} color={c.primary} />
              <Text style={[styles.title, { color: c.text }]}>随机漫步</Text>
            </View>
            {randomTotal > 1 && (
              <TouchableOpacity
                accessibilityRole="button"
                disabled={shuffling}
                onPress={() => void handleShuffle()}
                style={styles.shuffleBtn}
              >
                <Text style={[styles.shuffleText, { color: c.primary }]}>
                  {shuffling ? '抽取中…' : '换一条'}
                </Text>
              </TouchableOpacity>
            )}
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => navigation.navigate('Compose', { editItem: randomItem })}
            style={[styles.entry, { backgroundColor: c.background, borderColor: c.borderLight }]}
          >
            <Text style={[styles.meta, { color: c.textTertiary, marginBottom: 4 }]}>
              {formatShortDate(randomItem.createdAt)}
            </Text>
            <Text numberOfLines={4} style={[styles.body, { color: c.text }]}>
              {randomItem.content || '（无文字内容）'}
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 14, gap: 12 },
  card: {
    borderRadius: UI.radius.card,
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth ?? 0.5,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { fontSize: 15, fontWeight: '600' },
  meta: { fontSize: 12 },
  shuffleBtn: { paddingHorizontal: 8, paddingVertical: 4 },
  shuffleText: { fontSize: 13, fontWeight: '600' },
  entry: {
    borderRadius: UI.radius.field,
    padding: 12,
    borderWidth: StyleSheet.hairlineWidth ?? 0.5,
    marginTop: 6,
  },
  entryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  badge: { fontSize: 12, fontWeight: '600' },
  body: { fontSize: 13, lineHeight: 20 },
});
