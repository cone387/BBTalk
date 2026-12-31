import { UI } from '../theme/materials';
import React, { useCallback, useState, useSyncExternalStore } from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, Modal } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  listOutbox,
  onOutboxChange,
  retrySubmission,
  cancelSubmission,
  discardSubmission,
  resolveSubmission,
  drainOutbox,
  needsServerVerification,
  MAX_AUTO_ATTEMPTS,
  type QueuedSubmission,
} from '../services/outbox';
import { resolvePendingMediaUri } from '../services/pendingMedia';
import { createPrivacyOperation } from '../services/privacyOperation';
import { getSession, isCurrentSession } from '../services/session';
import { historyIsLocked, subscribeHistoryPrivacy, recordHistoryActivity } from '../services/historyPrivacy';
import { isSyncOnline, subscribeSyncConnectivity } from '../services/syncConnectivity';
import { restoreOutboxDraft } from '../services/drafts';
import { bbtalkApi } from '../services/api/bbtalkApi';
import { useTheme } from '../theme/ThemeContext';
import { xConfirm } from '../utils/crossAlert';
import { visibilityPresentation } from '../utils/visibilityPresentation';
import ImageViewer from '../components/ImageViewer';
import EmptyState from '../components/EmptyState';
import GlassIconButton from '../components/GlassIconButton';
import { useGlassPreferences } from '../theme/GlassPreferences';
import { THEMES } from '../theme/themes';

const labels = {
  queued: '已保存到本机 · 等待同步',
  syncing: '正在同步…',
  failed: '需要处理',
  conflict: '存在编辑冲突',
  synced: '已保存到服务器',
};

function formatFileSize(bytes?: number): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function statusHeading(entry: QueuedSubmission): string {
  if (entry.paused) return '自动同步已暂停 · 等待处理';
  const attempts = entry.attempts || 0;
  if (entry.state === 'syncing' && attempts > 0) {
    return `正在第 ${attempts + 1} 次同步…`;
  }
  if (entry.state === 'queued' && attempts > 0) {
    return `已尝试 ${attempts}/${MAX_AUTO_ATTEMPTS} 次 · 等待下次重试`;
  }
  return labels[entry.state];
}

export default function OutboxScreen() {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const c = theme.colors;
  const mediaTheme = THEMES.find(t => t.key === 'dark')!;
  const { reduceMotion } = useGlassPreferences();
  const locked = useSyncExternalStore(subscribeHistoryPrivacy, historyIsLocked, historyIsLocked);
  const online = useSyncExternalStore(subscribeSyncConnectivity, isSyncOnline, isSyncOnline);
  const [items, setItems] = useState<QueuedSubmission[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [message, setMessage] = useState('');
  const [resolving, setResolving] = useState(false);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [brokenMediaIds, setBrokenMediaIds] = useState<Record<string, boolean>>({});
  const resolvingRef = React.useRef(false);
  const retryingIdsRef = React.useRef(new Set<string>());
  const loadSeqRef = React.useRef(0);

  const resolve = (entry: QueuedSubmission, choice: 'cancel' | 'keep-server' | 'save-new') => {
    const operation = createPrivacyOperation();
    const descriptions = {
      cancel: ['停止自动提交？', '尚未发送的内容将转回草稿；结果未知的请求须先核对，不会删除已保存到服务器的记录。'],
      'keep-server': ['保留服务器版本？', '不覆盖服务器，本机修改转回草稿，不再自动提交。'],
      'save-new': ['本机版本另存新记录？', '保留服务器原记录，使用本机内容创建一条新记录。'],
    };
    xConfirm(
      descriptions[choice][0],
      descriptions[choice][1],
      () => {
        if (!operation.isCurrent() || resolvingRef.current) return;
        resolvingRef.current = true;
        setResolving(true);
        setMessage('正在处理…');
        const session = getSession();
        void resolveSubmission(entry.id, choice, session, operation.isCurrent)
          .then(result => {
            if (operation.isCurrent()) {
              setMessage(
                result === 'synced'
                  ? '已核对：原请求已保存到服务器，并未取消。'
                  : result === 'new'
                    ? '已另存为新记录，等待同步。'
                    : '已停止自动提交，本机内容保留在未完成记录中。',
              );
            }
          })
          .catch((e: any) => {
            if (operation.isCurrent()) setMessage(e.message || '处理失败，本机内容仍保留');
          })
          .finally(() => {
            resolvingRef.current = false;
            setResolving(false);
          });
      },
      undefined,
      { confirmText: '确认处理', cancelText: '继续保留' },
    );
  };

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (locked) { setItems([]); return; }
      const session = getSession();
      const load = () => {
        const seq = ++loadSeqRef.current;
        void listOutbox(session)
          .then(value => {
            if (active && seq === loadSeqRef.current && isCurrentSession(session)) { setItems([...value].reverse()); setError(''); }
          })
          .catch(() => { if (active && seq === loadSeqRef.current && isCurrentSession(session)) setError('无法读取同步记录，请重试'); })
          .finally(() => { if (active && seq === loadSeqRef.current) setLoading(false); });
      };
      load();
      const unsubscribe = onOutboxChange(load);
      return () => { active = false; unsubscribe(); };
    }, [locked, refresh]),
  );

  const retry = async (entry: QueuedSubmission, version?: string) => {
    if (historyIsLocked() || resolvingRef.current || retryingIdsRef.current.has(entry.id)) return;
    const session = getSession();
    retryingIdsRef.current.add(entry.id);
    setMessage('正在同步…');
    try {
      await retrySubmission(entry.id, version, session);
      await drainOutbox(session, () => true, { targetId: entry.id, respectBackoff: true });
      if (!isCurrentSession(session) || historyIsLocked()) return;
      const updated = (await listOutbox(session)).find(item => item.id === entry.id);
      if (!isCurrentSession(session) || historyIsLocked()) return;
      if (!updated || updated.state === 'synced') setMessage('');
      else if (updated.state === 'conflict') setMessage('存在编辑冲突，请先比较后处理');
      else setMessage(updated.error ? `同步未完成：${updated.error}` : '同步未完成，请检查网络后重试');
    } catch (e: any) {
      if (isCurrentSession(session) && !historyIsLocked()) {
        const reason = e?.message || '重试失败，内容仍保留在本机';
        setError(reason);
        setMessage(`同步失败：${reason}`);
      }
    } finally {
      retryingIdsRef.current.delete(entry.id);
    }
  };

  const stopSync = async (entry: QueuedSubmission) => {
    if (historyIsLocked() || resolvingRef.current) return;
    const session = getSession();
    try {
      await cancelSubmission(entry.id, session);
    } catch (e: any) {
      if (isCurrentSession(session)) setError(e.message || '停止同步失败');
    }
  };

  const discard = (entry: QueuedSubmission) => {
    if (historyIsLocked() || resolvingRef.current) return;
    const operation = createPrivacyOperation();
    const session = getSession();
    const uncertain = needsServerVerification(entry);
    xConfirm(
      '放弃并删除这条待同步记录？',
      uncertain
        ? '原请求可能已保存到服务器；此操作仅删除本机待同步记录及待上传附件引用，不会删除服务器端已保存的记录，且不可撤销。'
        : '删除后该条尚未上传的本机内容与待上传附件引用将被移除，且不可撤销。',
      () => {
        if (!operation.isCurrent() || resolvingRef.current || !isCurrentSession(session)) return;
        void discardSubmission(entry.id, session).catch((e: any) => {
          if (operation.isCurrent() && isCurrentSession(session)) setError(e.message || '删除失败，请重试');
        });
      },
      undefined,
      { confirmText: '确认删除', cancelText: '保留' },
    );
  };

  const edit = async (entry: QueuedSubmission) => {
    if (entry.paused || needsServerVerification(entry)) {
      setMessage('原请求结果尚未确认，请先核对结果后再修改');
      return;
    }
    const session = getSession();
    try {
      const original: any = entry.draft || {};
      const editItem = original.editItem || (entry.recordId ? await bbtalkApi.getBBTalk(entry.recordId) : undefined);
      if (!isCurrentSession(session) || historyIsLocked()) return;
      const draftKey = `compose_draft:${session.scope}:locked:outbox_${entry.id}`;
      await restoreOutboxDraft(
        draftKey,
        {
          ...original,
          version: 1,
          content: original.content ?? entry.payload.content,
          tagNames: original.tagNames ?? (original.content == null ? entry.payload.tags || [] : undefined),
          visibility: entry.payload.visibility,
          attachments: entry.payload.attachments || [],
          pendingMedia: entry.pendingMedia,
          location: entry.payload.context?.location || null,
          baseUpdatedAt: entry.expectedUpdatedAt,
          editItem,
          outboxId: entry.id,
        },
        session,
        entry.sourceDraftKey === draftKey ? entry.draft : undefined,
      );
      if (isCurrentSession(session) && !historyIsLocked()) navigation.navigate('Compose', { draftKey, editItem, outboxId: entry.id });
    } catch (e: any) {
      if (isCurrentSession(session)) setError(e.message || '无法打开编辑器，内容仍保留');
    }
  };

  if (locked) {
    return (
      <View style={{ flex: 1, padding: 24, backgroundColor: c.background }}>
        <Text style={{ color: c.text }}>同步记录已锁定</Text>
        <TouchableOpacity accessibilityRole="button" onPress={() => navigation.popToTop()} style={{ minHeight: 48, justifyContent: 'center' }}>
          <Text style={{ color: c.primary }}>返回首页解锁</Text>
        </TouchableOpacity>
      </View>
    );
  }
  const button = { minHeight: 48, justifyContent: 'center' as const, paddingHorizontal: 12 };
  return (
    <ScrollView onTouchStart={recordHistoryActivity} style={{ flex: 1, backgroundColor: c.background }} contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 32, width: '100%', maxWidth: 760, alignSelf: 'center' }}>
      <Text style={{ color: c.textSecondary, fontSize: 13, lineHeight: 20, marginBottom: 16 }}>
        {online ? '联网或回到前台时，会继续同步已保存的记录；大视频不会阻塞后续新记录。' : '当前离线，记录保存在本机，联网后继续同步。'}
      </Text>
      {!!message && <Text accessibilityLiveRegion="polite" style={{ color: c.text, marginBottom: 12 }}>{message}</Text>}
      {resolving && <ActivityIndicator color={c.primary} />}
      {loading && <ActivityIndicator color={c.primary} />}
      {!!error && (
        <TouchableOpacity accessibilityRole="button" style={button} onPress={() => setRefresh(v => v + 1)}>
          <Text style={{ color: c.danger }}>{error}</Text>
        </TouchableOpacity>
      )}
      {!loading && !error && !items.length && (
        <EmptyState
          icon="cloud-done-outline"
          iconColor={c.textTertiary}
          title="没有待同步记录"
          hint="所有记录均已同步到服务器。"
        />
      )}
      {items.map(entry => {
        const displayError = entry.error || entry.lastError;
        const retryAtMs = entry.nextRetryAt ? Date.parse(entry.nextRetryAt) : Number.NaN;
        const hasRetrySchedule =
          online && entry.state === 'queued' && !entry.paused && Number.isFinite(retryAtMs) && retryAtMs > Date.now();
        return (
          <View key={entry.id} style={{ padding: 16, marginBottom: 12, borderRadius: UI.radius.card, backgroundColor: c.surface }}>
            <Text style={{ color: entry.paused || ['failed', 'conflict'].includes(entry.state) ? c.danger : c.primary, marginBottom: 8 }}>
              {statusHeading(entry)}
            </Text>
            <Text style={{ color: c.text, fontSize: 16, lineHeight: 25 }}>{entry.payload.content}</Text>
            <Text style={{ color: c.textSecondary, marginTop: 8 }}>
              {entry.payload.visibility === 'public' ? `${visibilityPresentation('public').label} · ` : ''}{new Date(entry.createdAt).toLocaleString()}
            </Text>
            {entry.pendingMedia.map(media => {
              const sizeLabel = formatFileSize(media.size);
              const dimsLabel = media.width && media.height ? `${media.width}×${media.height}` : '';
              const metaParts = [sizeLabel, dimsLabel].filter(Boolean).join(' · ');
              const nameLabel = media.name.startsWith('voice_') ? '语音记录' : media.name;
              const isImage = media.mime?.startsWith('image/');
              const resolvedUri = typeof resolvePendingMediaUri === 'function' ? resolvePendingMediaUri(media.uri) : media.uri;
              const isBroken = Boolean(brokenMediaIds[media.id]);
              return (
                <View key={media.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 }}>
                  {isImage && (
                    isBroken ? (
                      <View style={{ width: 52, height: 52, borderRadius: 8, backgroundColor: c.surfaceSecondary, borderWidth: 1, borderColor: c.danger, justifyContent: 'center', alignItems: 'center' }}>
                        <Ionicons name="image-outline" size={22} color={c.danger} />
                      </View>
                    ) : (
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={`查看待上传图片 ${nameLabel}`}
                        onPress={() => setPreviewImage(resolvedUri)}
                      >
                        <Image
                          source={{ uri: resolvedUri }}
                          style={{ width: 52, height: 52, borderRadius: 8, backgroundColor: c.borderLight }}
                          contentFit="cover"
                          onError={() => setBrokenMediaIds(prev => (prev[media.id] ? prev : { ...prev, [media.id]: true }))}
                        />
                      </TouchableOpacity>
                    )
                  )}
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={{ color: c.text, fontSize: 14 }}>
                      {nameLabel}
                    </Text>
                    <Text style={{ color: isBroken ? c.danger : c.textSecondary, fontSize: 12, marginTop: 2 }}>
                      {isBroken
                        ? `本机原图已丢失${metaParts ? ` (${metaParts})` : ''} · 请点“修改后重试”替换`
                        : `${metaParts ? `${metaParts} · ` : ''}待上传`}
                    </Text>
                  </View>
                </View>
              );
            })}
            {hasRetrySchedule && (
              <Text style={{ color: c.textSecondary, marginTop: 6, fontSize: 13 }}>
                下次自动重试：{new Date(entry.nextRetryAt!).toLocaleTimeString()}
              </Text>
            )}
            {!!displayError && entry.state !== 'synced' && (
              <Text style={{ color: c.danger, marginTop: 8 }}>
                {entry.state === 'syncing' ? `上次失败原因：${displayError}` : displayError}
              </Text>
            )}
            {entry.conflict && (
              <View style={{ marginTop: 12 }}>
                <Text style={{ color: c.text, fontWeight: '600' }}>服务器最新版本</Text>
                <Text style={{ color: c.text, lineHeight: 24 }}>{entry.conflict.content}</Text>
                <Text style={{ color: c.textSecondary }}>
                  标签：{entry.conflict.tags.map(tag => tag.name).join('、') || '无'} · {visibilityPresentation(entry.conflict.visibility).label} · {entry.conflict.attachments.length} 个附件
                </Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  style={button}
                  onPress={() => {
                    const operation = createPrivacyOperation();
                    xConfirm(
                      '使用本机修改更新？',
                      '服务器版本会被这份本机修改替换；如果服务器再次变化，会再次提示冲突。',
                      () => {
                        if (!operation.isCurrent() || resolvingRef.current) return;
                        void retry(entry, entry.conflict?.updatedAt);
                      },
                      undefined,
                      { confirmText: '确认更新', cancelText: '继续保留两份' },
                    );
                  }}
                >
                  <Text style={{ color: c.primary }}>比较后，使用本机修改更新</Text>
                </TouchableOpacity>
              </View>
            )}
            <View pointerEvents={resolving ? 'none' : 'auto'} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
              {entry.state === 'conflict' && (
                <>
                  <TouchableOpacity accessibilityRole="button" style={button} onPress={() => resolve(entry, 'keep-server')}>
                    <Text style={{ color: c.primary }}>保留服务器版本</Text>
                  </TouchableOpacity>
                  <TouchableOpacity accessibilityRole="button" style={button} onPress={() => resolve(entry, 'save-new')}>
                    <Text style={{ color: c.primary }}>本机版本另存新记录</Text>
                  </TouchableOpacity>
                </>
              )}
              {entry.state === 'syncing' && (
                <TouchableOpacity accessibilityRole="button" style={button} onPress={() => { void stopSync(entry); }}>
                  <Text style={{ color: c.danger }}>停止同步</Text>
                </TouchableOpacity>
              )}
              {entry.state !== 'synced' && entry.state !== 'syncing' && (
                <TouchableOpacity accessibilityRole="button" style={button} onPress={() => resolve(entry, 'cancel')}>
                  <Text style={{ color: c.danger }}>{needsServerVerification(entry) ? '停止自动提交并核对结果' : '转回草稿，不再提交'}</Text>
                </TouchableOpacity>
              )}
              {['queued', 'failed'].includes(entry.state) && (
                <TouchableOpacity accessibilityRole="button" style={button} onPress={() => { void retry(entry); }}>
                  <Text style={{ color: c.primary }}>{entry.state === 'queued' && (entry.attempts || 0) > 0 ? '立即重试' : '重试同步'}</Text>
                </TouchableOpacity>
              )}
              {['queued', 'failed'].includes(entry.state) && !entry.paused && !needsServerVerification(entry) && (
                <TouchableOpacity accessibilityRole="button" style={button} onPress={() => { void edit(entry); }}>
                  <Text style={{ color: c.primary }}>{entry.state === 'failed' ? '修改后重试' : '修改记录'}</Text>
                </TouchableOpacity>
              )}
              {['queued', 'failed'].includes(entry.state) && (
                <TouchableOpacity accessibilityRole="button" style={button} onPress={() => discard(entry)}>
                  <Text style={{ color: c.danger }}>放弃删除</Text>
                </TouchableOpacity>
              )}
              {entry.state === 'synced' && entry.record && (
                <TouchableOpacity accessibilityRole="button" style={button} onPress={() => navigation.navigate('Compose', { editItem: entry.record })}>
                  <Text style={{ color: c.primary }}>查看记录</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        );
      })}
      <Modal visible={Boolean(previewImage)} transparent presentationStyle="overFullScreen" animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={() => setPreviewImage(null)}>
        {previewImage && (
          <View style={{ flex: 1, backgroundColor: '#000' }}>
            <ImageViewer imageUrl={previewImage} onClose={() => setPreviewImage(null)} />
            <GlassIconButton theme={mediaTheme} icon="close" accessibilityLabel="关闭照片" onPress={() => setPreviewImage(null)} style={{ position: 'absolute', top: insets.top + 12, right: 16 }} />
          </View>
        )}
      </Modal>
    </ScrollView>
  );
}
