import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useVideoPlayer, VideoView, type VideoThumbnail } from 'expo-video';
import type { Attachment } from '../types';
import { buildImageSource } from '../utils/imageSource';
import { getSession, isCurrentSession, onSessionChange } from '../services/session';
import { capturePrivacyPlaybackGuard, usePauseOnPrivacySuspension } from '../hooks/usePauseOnPrivacySuspension';
import { getCachedVideoThumbnail, loadVideoThumbnail } from '../services/videoThumbnail';
import { videoCachePath, videoStagingPath } from '../services/videoCache';

async function enableVideoAudio() {
  if (Platform.OS === 'web') return;
  try {
    const audio = require('expo-audio') as typeof import('expo-audio');
    await audio.setAudioModeAsync?.({ playsInSilentMode: true, allowsRecording: false });
  } catch {
    /* ignore audio mode errors in tests or unsupported platforms */
  }
}

async function downloadVideoToCache(attachment: Attachment, scope: string | null): Promise<string | null> {
  if (Platform.OS === 'web' || !attachment.url) return null;
  try {
    const FileSystem = require('expo-file-system/legacy') as typeof import('expo-file-system/legacy');
    const dest = videoCachePath(attachment, scope);
    const existing = await FileSystem.getInfoAsync(dest);
    if (existing.exists) return dest;

    const getHeaders = () => {
      const src = buildImageSource(attachment.url);
      return typeof src === 'string' ? undefined : src.headers;
    };

    const attempt = async () => {
      const staging = videoStagingPath(dest);
      try {
        const res = await FileSystem.downloadAsync(attachment.url, staging, { headers: getHeaders() });
        if (res.status >= 200 && res.status < 300) {
          await FileSystem.moveAsync({ from: staging, to: dest });
          return { ok: true as const, status: res.status, uri: dest };
        }
        await FileSystem.deleteAsync(staging, { idempotent: true }).catch(() => {});
        return { ok: false as const, status: res.status, uri: null };
      } catch {
        await FileSystem.deleteAsync(staging, { idempotent: true }).catch(() => {});
        return { ok: false as const, status: 0, uri: null };
      }
    };

    let result = await attempt();
    if (!result.ok && (result.status === 401 || result.status === 404)) {
      const { refreshAccessToken } = require('../services/auth') as typeof import('../services/auth');
      if (await refreshAccessToken()) {
        result = await attempt();
      }
    }
    return result.ok ? result.uri : null;
  } catch {
    return null;
  }
}

interface Props {
  attachment: Attachment;
  autoPlay?: boolean;
}

/**
 * VideoPlayerButton — 内联视频播放器。
 * 闲置时展示提取的视频首帧封面与居中播放按钮（不长期占用解码器），
 * 点击后原地内联播放，保持卡片尺寸稳定。
 */
export default function VideoPlayerButton({ attachment, autoPlay = false }: Props) {
  const session = React.useSyncExternalStore(onSessionChange, getSession, getSession);
  return (
    <VideoCard
      key={`${session.generation}:${attachment.uid}:${attachment.url}`}
      attachment={attachment}
      autoPlay={autoPlay}
    />
  );
}

function VideoCard({ attachment, autoPlay }: Props) {
  const [requested, setRequested] = useState(() => {
    if (!autoPlay) return false;
    const canPlay = capturePrivacyPlaybackGuard();
    return canPlay();
  });
  const [error, setError] = useState(false);
  const [thumbnail, setThumbnail] = useState<VideoThumbnail | null>(() => {
    const cached = getCachedVideoThumbnail(attachment.url);
    return cached ?? null;
  });
  const session = React.useRef(getSession()).current;
  const failed = useCallback(() => {
    setError(true);
    setRequested(false);
  }, []);

  useEffect(() => {
    if (requested || thumbnail || !attachment.url) return;
    let alive = true;
    void loadVideoThumbnail(attachment.url).then(frame => {
      if (alive && frame && isCurrentSession(session)) {
        setThumbnail(frame);
      }
    });
    return () => {
      alive = false;
    };
  }, [attachment.url, requested, session, thumbnail]);

  const label = `播放视频 ${attachment.originalFilename || attachment.filename || ''}`;

  if (!requested) {
    return (
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={label}
        activeOpacity={0.88}
        style={[styles.videoView, styles.placeholder]}
        onPress={() => {
          const canPlay = capturePrivacyPlaybackGuard();
          if (!isCurrentSession(session) || !canPlay()) return;
          setError(false);
          setRequested(true);
        }}
      >
        {thumbnail && (
          <Image
            source={thumbnail}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
          />
        )}
        <View style={[StyleSheet.absoluteFill, thumbnail ? styles.scrim : styles.fallbackBg]} />
        <View style={styles.playBadge}>
          <Ionicons name="play" size={26} color="#fff" style={{ marginLeft: 3 }} />
        </View>
        {error ? (
          <View style={styles.errorPill}>
            <Text style={styles.errorText}>视频加载失败，点击重试</Text>
          </View>
        ) : (
          <View style={styles.videoTag}>
            <Ionicons name="videocam" size={12} color="#fff" />
            <Text style={styles.videoTagText}>视频</Text>
          </View>
        )}
      </TouchableOpacity>
    );
  }

  return (
    <ActiveVideo attachment={attachment} onError={failed} onClose={() => setRequested(false)} />
  );
}

function ActiveVideo({ attachment, onError, onClose }: { attachment: Attachment; onError: () => void; onClose: () => void }) {
  const [buffering, setBuffering] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const readyStartedRef = React.useRef(false);
  const fallbackTriedRef = React.useRef(false);
  const aliveRef = React.useRef(true);
  const session = React.useRef(getSession()).current;
  const playGuard = React.useRef(capturePrivacyPlaybackGuard()).current;

  const source = useMemo(() => buildImageSource(attachment.url), [attachment.url]);

  const player = useVideoPlayer(source, p => {
    if (playGuard()) {
      void enableVideoAudio();
      p.play();
    }
  });
  const videoViewRef = React.useRef<any>(null);
  usePauseOnPrivacySuspension(player);

  useEffect(() => {
    aliveRef.current = true;
    readyStartedRef.current = false;

    const startPlayback = () => {
      if (!aliveRef.current || !playGuard()) return;
      void enableVideoAudio();
      try {
        player.play();
      } catch {
        onError();
      }
    };

    const subscription = player.addListener('statusChange', ({ status }) => {
      if (!aliveRef.current) return;
      if (status === 'loading') {
        setBuffering(true);
      } else if (status === 'readyToPlay') {
        setBuffering(false);
        if (!readyStartedRef.current) {
          readyStartedRef.current = true;
          startPlayback();
        }
      } else if (status === 'error') {
        setBuffering(false);
        if (!fallbackTriedRef.current && Platform.OS !== 'web' && typeof (player as any).replaceAsync === 'function') {
          fallbackTriedRef.current = true;
          setDownloading(true);
          void downloadVideoToCache(attachment, session.scope).then(async cached => {
            if (!aliveRef.current || !isCurrentSession(session)) return;
            setDownloading(false);
            if (cached) {
              readyStartedRef.current = false;
              try {
                await (player as any).replaceAsync({ uri: cached });
                startPlayback();
              } catch {
                if (aliveRef.current) onError();
              }
            } else {
              onError();
            }
          });
        } else {
          onError();
        }
      }
    });

    startPlayback();

    return () => {
      aliveRef.current = false;
      subscription.remove();
      try {
        player.pause();
      } catch {
        /* useVideoPlayer also releases on unmount. */
      }
    };
  }, [player, onError, attachment, playGuard, session]);

  const enterFullscreen = () => {
    try {
      void videoViewRef.current?.enterFullscreen?.();
    } catch {
      /* native controls still allow fullscreen */
    }
  };

  return (
    <Pressable style={styles.videoWrap} onPress={e => e?.stopPropagation?.()}>
      <VideoView
        ref={videoViewRef}
        player={player}
        style={styles.videoView}
        allowsFullscreen
        allowsPictureInPicture={false}
        contentFit="contain"
        nativeControls
        accessibilityLabel={`播放视频 ${attachment.originalFilename || attachment.filename || ''}`}
      />
      {(buffering || downloading) && (
        <View pointerEvents="none" style={styles.loadingOverlay}>
          <ActivityIndicator size="small" color="#fff" />
          <Text style={styles.loadingText}>{downloading ? '正在缓存视频…' : '正在缓冲…'}</Text>
        </View>
      )}
      <View style={styles.overlayActions}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="全屏播放"
          style={styles.overlayBtn}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          onPress={enterFullscreen}
        >
          <Ionicons name="expand-outline" size={16} color="#fff" />
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="关闭视频"
          style={styles.overlayBtn}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          onPress={onClose}
        >
          <Ionicons name="close" size={16} color="#fff" />
        </TouchableOpacity>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  videoWrap: { borderRadius: 12, overflow: 'hidden', position: 'relative' },
  videoView: { width: '100%', aspectRatio: 16 / 9, backgroundColor: '#141519', borderRadius: 12, overflow: 'hidden' },
  placeholder: { alignItems: 'center', justifyContent: 'center' },
  fallbackBg: { backgroundColor: '#1C1E26' },
  scrim: { backgroundColor: 'rgba(0,0,0,0.22)' },
  playBadge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(0,0,0,0.52)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoTag: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.52)',
  },
  videoTagText: { color: '#fff', fontSize: 11, fontWeight: '500' },
  errorPill: {
    position: 'absolute',
    bottom: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(220,38,38,0.85)',
  },
  errorText: { color: '#fff', fontSize: 12, fontWeight: '500' },
  overlayActions: {
    position: 'absolute',
    top: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  overlayBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(0,0,0,0.58)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  loadingText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '500',
  },
});
