jest.mock('react-native', () => ({
  ActivityIndicator: 'ActivityIndicator',
  Linking: { openSettings: jest.fn() },
  ScrollView: 'ScrollView',
  StyleSheet: { create: (v: unknown) => v },
  Switch: 'Switch',
  Text: 'Text',
  TextInput: 'TextInput',
  TouchableOpacity: 'TouchableOpacity',
  View: 'View',
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Icon' }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 34 }) }));
jest.mock('../../src/theme/ThemeContext', () => ({
  useTheme: () => ({ theme: require('../../src/theme/themes').THEMES[0] }),
}));
jest.mock('../../src/services/reminders', () => ({
  loadSettings: jest.fn(),
  applySettings: jest.fn(),
}));

import React from 'react';
import ReminderSettingsScreen from '../../src/screens/ReminderSettingsScreen';
import { applySettings, loadSettings } from '../../src/services/reminders';

const { create, act } = require('react-test-renderer');

let tree: any;
const settle = async (rounds = 3) => {
  for (let i = 0; i < rounds; i += 1) {
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
    });
  }
};

const childText = (children: any): string =>
  typeof children === 'string'
    ? children
    : typeof children === 'number'
      ? String(children)
      : Array.isArray(children)
        ? children.map(childText).join('')
        : '';

const byLabel = (type: string, label: string) =>
  tree.root.findAllByType(type).find((n: any) => n.props.accessibilityLabel === label);

const hasText = (s: string) =>
  tree.root.findAllByType('Text').some((t: any) => childText(t.props.children).includes(s));

const baseSettings = {
  delivery_enabled: true,
  enabled: true,
  start: 9 * 60,
  end: 21 * 60,
  minimum: 2,
  maximum: 4,
  timezone: 'Asia/Shanghai',
  revision: 1,
  receiver: 'dev-1',
  thisDevice: true,
};

beforeEach(() => {
  jest.clearAllMocks();
  (loadSettings as jest.Mock).mockResolvedValue(baseSettings);
  (applySettings as jest.Mock).mockImplementation(async (next: any) => next);
});

afterEach(() => {
  act(() => {
    tree?.unmount();
  });
  tree = undefined;
});

async function mount() {
  await act(async () => {
    tree = create(<ReminderSettingsScreen />);
  });
  await settle();
}

describe('ReminderSettingsScreen', () => {
  it('loads settings and renders presets, steppers, and device badge', async () => {
    await mount();
    expect(byLabel('Switch', '记录提醒开关')!.props.value).toBe(true);
    expect(byLabel('TextInput', '开始时间')!.props.value).toBe('09:00');
    expect(byLabel('TextInput', '结束时间')!.props.value).toBe('21:00');
    expect(hasText('本机接收')).toBe(true);
    expect(hasText('2–4 次')).toBe(true);
  });

  it('auto-saves time presets and count steppers immediately without a save button', async () => {
    await mount();
    await act(async () => {
      byLabel('TouchableOpacity', '预设时段 10:00 – 22:00')!.props.onPress();
    });
    await settle();
    expect(byLabel('TextInput', '开始时间')!.props.value).toBe('10:00');
    expect(byLabel('TextInput', '结束时间')!.props.value).toBe('22:00');
    expect(applySettings).toHaveBeenCalledWith(
      expect.objectContaining({ start: 600, end: 1320 }),
      false,
    );

    await act(async () => {
      byLabel('TouchableOpacity', '增加最少次数')!.props.onPress();
    });
    await settle();
    await act(async () => {
      byLabel('TouchableOpacity', '增加最多次数')!.props.onPress();
    });
    await settle();

    expect(applySettings).toHaveBeenLastCalledWith(
      expect.objectContaining({ start: 600, end: 1320, minimum: 3, maximum: 5 }),
      false,
    );
    expect(hasText('修改后自动保存')).toBe(true);
  });

  it('keeps minimum <= maximum when adjusting steppers', async () => {
    (loadSettings as jest.Mock).mockResolvedValue({ ...baseSettings, minimum: 3, maximum: 3 });
    await mount();
    await act(async () => {
      byLabel('TouchableOpacity', '增加最少次数')!.props.onPress();
    });
    expect(byLabel('Text', '最少次数数值')!.props.children.join('')).toBe('4 次');
    expect(byLabel('Text', '最多次数数值')!.props.children.join('')).toBe('4 次');
  });

  it('auto-saves immediately when toggling the master switch on', async () => {
    (loadSettings as jest.Mock).mockResolvedValue({ ...baseSettings, enabled: false, receiver: null, thisDevice: false });
    (applySettings as jest.Mock).mockResolvedValue({ ...baseSettings, enabled: true, receiver: 'dev-2', thisDevice: true });
    await mount();
    expect(byLabel('Switch', '记录提醒开关')!.props.value).toBe(false);
    await act(async () => {
      byLabel('Switch', '记录提醒开关')!.props.onValueChange(true);
    });
    await settle();
    expect(applySettings).toHaveBeenCalledWith(expect.objectContaining({ enabled: true }), true);
    expect(byLabel('Switch', '记录提醒开关')!.props.value).toBe(true);
    expect(hasText('修改后自动保存')).toBe(true);
  });
});
