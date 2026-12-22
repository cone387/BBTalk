import { historyIsLocked, subscribeHistoryPrivacy, recordHistoryActivity } from '../services/historyPrivacy';
import React, { useState, useSyncExternalStore } from 'react';
import { ScrollView, View, Text, TouchableOpacity, Modal, Linking, Platform } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Markdown from 'react-native-markdown-display';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { useAppSelector } from '../store/hooks';
import { getMarkdownStyles } from '../utils/markdownStyles';
import { buildImageSource } from '../utils/imageSource';
import { formatTime } from '../utils/formatTime';
import { visibilityPresentation } from '../utils/visibilityPresentation';
import AttachmentOpenButton from '../components/AttachmentOpenButton';
import AudioPlayerButton from '../components/AudioPlayerButton';
import VideoPlayerButton from '../components/VideoPlayerButton';
import ImageViewer from '../components/ImageViewer';
import GlassIconButton from '../components/GlassIconButton';
import { THEMES } from '../theme/themes';
import { useGlassPreferences } from '../theme/GlassPreferences';
import { useMediaStatusBar } from '../hooks/useMediaStatusBar';
import type { BBTalk } from '../types';
import { buildMapUrl, formatLocationDetail, formatLocationLabel, normalizeLocation } from '../utils/location';
import { xConfirm } from '../utils/crossAlert';

export default function RecordDetailScreen() {
  const locked = useSyncExternalStore(subscribeHistoryPrivacy, historyIsLocked, historyIsLocked);
  const navigation = useNavigation<any>();
  const { params } = useRoute<any>();
  const original = params?.item as BBTalk | undefined;
  const targetId = original?.id ?? (typeof params?.uid === 'string' ? params.uid : undefined);
  const item = useAppSelector(s => targetId ? s.bbtalk.bbtalks.find(b => b.id === targetId) : undefined) || original;
  const { theme } = useTheme(); const c = theme.colors;
  const { reduceMotion } = useGlassPreferences();
  const mediaTheme = THEMES.find(t => t.key === 'dark')!;
  const insets = useSafeAreaInsets();
  const [imageIndex, setImageIndex] = useState<number | null>(null);
  useMediaStatusBar(navigation, imageIndex !== null && !locked, theme.key);
  if (locked) return <View style={{ flex: 1, padding: 24, backgroundColor: c.background, justifyContent: 'center', alignItems: 'center' }}><Ionicons name="lock-closed-outline" size={36} color={c.primary} /><Text style={{ color: c.text, marginVertical: 16 }}>记录已锁定</Text><TouchableOpacity accessibilityRole="button" onPress={() => navigation.popToTop()} style={{ minHeight: 48, justifyContent: 'center' }}><Text style={{ color: c.primary }}>返回首页解锁</Text></TouchableOpacity></View>;
  if (!item) return <View style={{ flex: 1, padding: 24, backgroundColor: c.background, justifyContent: 'center', alignItems: 'center' }}><Text style={{ color: c.text }}>请从记录列表选择一条记录。</Text><TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate('Home', { screen: 'Records' })} style={{ minHeight: 48, justifyContent: 'center' }}><Text style={{ color: c.primary }}>查看记录</Text></TouchableOpacity></View>;
  const images = item.attachments.filter(a => a.type === 'image');
  const loc = normalizeLocation(item.context?.location);
  const openLocation = () => {
    if (!loc) return;
    const { title, message } = formatLocationDetail(loc);
    xConfirm(title, message, () => {
      Linking.openURL(buildMapUrl(loc, Platform.OS)).catch(() => {});
    }, undefined, { confirmText: '在地图中打开', cancelText: '关闭' });
  };
  return <View style={{ flex: 1, backgroundColor: c.background }}>
    <ScrollView onTouchStart={recordHistoryActivity} onScrollBeginDrag={recordHistoryActivity} contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 32, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <Text style={{ fontSize: 13, color: c.textSecondary }}>
          {formatTime(item.createdAt)}{item.visibility === 'public' ? ` · ${visibilityPresentation(item.visibility).label}` : ''}
        </Text>
        <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate('Compose', { editItem: item })} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Ionicons name="create-outline" size={18} color={c.primary} /><Text style={{ color: c.primary }}>编辑</Text>
        </TouchableOpacity>
      </View>
      <Markdown style={getMarkdownStyles(c)}>{item.content}</Markdown>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 16 }}>{item.tags.map(tag => <Text key={tag.id} style={{ color: c.primary }}>#{tag.name}</Text>)}</View>
      {loc && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`查看位置 ${formatLocationLabel(loc)}`}
          onPress={openLocation}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 16, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, backgroundColor: c.surface, alignSelf: 'flex-start' }}
        >
          <Ionicons name="location-outline" size={16} color={c.primary} />
          <View style={{ flexShrink: 1 }}>
            <Text style={{ fontSize: 13, fontWeight: '500', color: c.text }} numberOfLines={1}>{formatLocationLabel(loc)}</Text>
            {!!loc.address && loc.address !== formatLocationLabel(loc) && (
              <Text style={{ fontSize: 11, color: c.textSecondary, marginTop: 1 }} numberOfLines={1}>{loc.address}</Text>
            )}
          </View>
        </TouchableOpacity>
      )}
      <View style={{ gap: 12 }}>{item.attachments.map(att => att.type === 'image' ? <TouchableOpacity key={att.uid} accessibilityRole="button" accessibilityLabel="查看照片" onPress={() => setImageIndex(images.findIndex(a => a.uid === att.uid))}>
        <Image source={buildImageSource(att.url)} style={{ width: '100%', height: 260, borderRadius: 12 }} contentFit="contain" />
      </TouchableOpacity> : att.type === 'audio' ? <AudioPlayerButton key={att.uid} attachment={att} /> : att.type === 'video' ? <VideoPlayerButton key={att.uid} attachment={att} /> : <AttachmentOpenButton key={att.uid} attachment={att} style={{ padding: 16, borderRadius: 12, backgroundColor: c.surface }}><Text style={{ color: c.primary }}>{att.originalFilename || att.filename || '打开附件'}</Text></AttachmentOpenButton>)}</View>
    </ScrollView>
    <Modal visible={imageIndex !== null} transparent animationType={reduceMotion ? 'none' : 'fade'} presentationStyle="overFullScreen" onRequestClose={() => setImageIndex(null)}>{imageIndex !== null && <View style={{ flex: 1, backgroundColor: '#000' }}><ImageViewer imageUrl={images[imageIndex].url} onClose={() => setImageIndex(null)} /><GlassIconButton theme={mediaTheme} icon="close" accessibilityLabel="关闭照片" onPress={() => setImageIndex(null)} style={{ position: 'absolute', top: insets.top + 12, right: 16 }} /></View>}</Modal>
  </View>;
}
