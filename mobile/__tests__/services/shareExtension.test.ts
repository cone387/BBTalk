jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
  NativeModules: {},
}));

import { NativeModules, Platform } from 'react-native';
import {
  consumePendingShare,
  formatSharedPayload,
  isShareBridgeSupported,
  normalizeSharedPayload,
} from '../../src/services/shareExtension';

describe('shareExtension service', () => {
  const originalOS = Platform.OS;

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
    delete (NativeModules as Record<string, unknown>).BBTalkShareBridge;
  });

  it('normalizes valid shared payloads and filters invalid files', () => {
    const normalized = normalizeSharedPayload({
      id: 'share-1',
      title: '  Example Article  ',
      url: 'https://example.com/post',
      text: '  Great read ',
      files: [
        { uri: 'file:///inbox/a.jpg', name: 'a.jpg', mime: 'image/jpeg', size: 2048 },
        { uri: '', name: 'empty.jpg', mime: 'image/jpeg' },
        null,
      ],
    });

    expect(normalized).toEqual({
      id: 'share-1',
      title: 'Example Article',
      url: 'https://example.com/post',
      text: 'Great read',
      files: [{ uri: 'file:///inbox/a.jpg', name: 'a.jpg', mime: 'image/jpeg', size: 2048 }],
      createdAt: undefined,
    });
  });

  it('returns null for empty payloads', () => {
    expect(normalizeSharedPayload(null)).toBeNull();
    expect(normalizeSharedPayload({})).toBeNull();
    expect(normalizeSharedPayload({ text: '   ', files: [] })).toBeNull();
  });

  it('formats web URL with title and places cursor at start', () => {
    const draft = formatSharedPayload({
      id: 's-url',
      title: 'Apple [News]',
      url: 'https://apple.com',
      files: [],
    });
    expect(draft).toEqual({
      content: '\n\n[Apple News](https://apple.com)',
      cursorAtStart: true,
      files: [],
    });
  });

  it('formats plain text without forcing cursor at start', () => {
    const draft = formatSharedPayload({
      id: 's-text',
      text: '突然想到一个好点子',
      files: [],
    });
    expect(draft).toEqual({
      content: '突然想到一个好点子',
      cursorAtStart: false,
      files: [],
    });
  });

  it('formats text + url together without duplicate URL text', () => {
    const draft = formatSharedPayload({
      id: 's-both',
      text: '这篇文章讲得很清楚',
      title: 'WidgetKit 指南',
      url: 'https://developer.apple.com/widgetkit',
      files: [],
    });
    expect(draft).toEqual({
      content: '这篇文章讲得很清楚\n\n[WidgetKit 指南](https://developer.apple.com/widgetkit)',
      cursorAtStart: false,
      files: [],
    });
  });

  it('consumes pending share from native bridge on iOS and degrades safely when absent', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    expect(isShareBridgeSupported()).toBe(false);
    expect(await consumePendingShare()).toBeNull();

    const consumeMock = jest.fn().mockResolvedValue(
      JSON.stringify({
        id: 'native-1',
        url: 'https://bbtalk.space',
        title: 'BBTalk',
        files: [],
      }),
    );
    (NativeModules as Record<string, unknown>).BBTalkShareBridge = {
      consumePendingShare: consumeMock,
    };

    expect(isShareBridgeSupported()).toBe(true);
    const payload = await consumePendingShare();
    expect(consumeMock).toHaveBeenCalledTimes(1);
    expect(payload?.id).toBe('native-1');
    expect(payload?.url).toBe('https://bbtalk.space');
  });
});
