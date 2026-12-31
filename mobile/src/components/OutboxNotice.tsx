import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import {
  isActionableOutboxEntry,
  listOutbox,
  onOutboxChange,
  type QueuedSubmission,
} from '../services/outbox';
import { getSession, isCurrentSession, onSessionChange } from '../services/session';
import { useTheme } from '../theme/ThemeContext';

function formatActionableStatus(actionable: QueuedSubmission[]): string {
  const count = actionable.length;
  const allConflicts = actionable.every(item => item.state === 'conflict' && !item.paused);
  if (allConflicts) return `${count} 条记录存在同步冲突 · 点击处理`;
  const allPaused = actionable.every(item => Boolean(item.paused));
  if (allPaused) return `${count} 条记录同步已暂停 · 点击处理`;
  const hasFailed = actionable.some(item => item.state === 'failed');
  if (hasFailed) return `${count} 条记录同步失败 · 点击处理`;
  return `${count} 条记录同步需要处理 · 点击处理`;
}

export default function OutboxNotice() {
  const navigation = useNavigation<any>();
  const { theme: { colors: c } } = useTheme();
  const [items, setItems] = useState<QueuedSubmission[]>([]);
  const [error, setError] = useState(false);
  const activeRef = useRef(true);
  const requestSeqRef = useRef(0);
  const lastScopeRef = useRef<string | undefined>(getSession().scope);

  const refresh = useCallback(() => {
    if (!activeRef.current) return;
    const seq = ++requestSeqRef.current;
    const session = getSession();
    if (session.scope !== lastScopeRef.current) {
      lastScopeRef.current = session.scope;
      setItems([]);
      setError(false);
    }
    if (!session.scope) {
      setItems([]);
      setError(false);
      return;
    }
    void listOutbox(session)
      .then(value => {
        if (activeRef.current && seq === requestSeqRef.current && isCurrentSession(session)) {
          setItems(value);
          setError(false);
        }
      })
      .catch(() => {
        if (activeRef.current && seq === requestSeqRef.current && isCurrentSession(session)) {
          setError(true);
        }
      });
  }, []);

  useEffect(() => {
    activeRef.current = true;
    refresh();
    const stopOutbox = onOutboxChange(refresh);
    const stopSession = onSessionChange(refresh);
    const stopFocus = navigation.addListener?.('focus', refresh);
    return () => {
      activeRef.current = false;
      requestSeqRef.current += 1;
      stopOutbox();
      stopSession();
      stopFocus?.();
    };
  }, [navigation, refresh]);

  const actionable = items.filter(isActionableOutboxEntry);
  if (!actionable.length && !error) return null;

  const statusText = error
    ? '无法读取同步状态 · 点击重试'
    : formatActionableStatus(actionable);

  return (
    <TouchableOpacity
      accessibilityRole="button"
      onPress={() => (error ? refresh() : navigation.navigate('Outbox'))}
      style={{
        minHeight: 48,
        paddingHorizontal: 14,
        paddingVertical: 12,
        marginBottom: 8,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: c.borderLight,
        backgroundColor: c.surface,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
      }}
    >
      <Ionicons name="alert-circle-outline" size={18} color={c.danger} />
      <View style={{ flex: 1 }}>
        <Text accessibilityLiveRegion="polite" style={{ color: c.danger, fontSize: 14, fontWeight: '500' }}>
          {statusText}
        </Text>
      </View>
      <Ionicons name={error ? 'refresh-outline' : 'chevron-forward'} size={16} color={c.textTertiary} />
    </TouchableOpacity>
  );
}
