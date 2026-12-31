import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import ReminderSettingsScreen from '../src/screens/ReminderSettingsScreen';
import { loadSettings, applySettings } from '../src/services/reminders';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('../src/services/reminders', () => ({
  loadSettings: jest.fn(), applySettings: jest.fn(),
}));
jest.mock('../src/theme/ThemeContext', () => ({ useTheme: () => ({ theme: { colors: {} } }) }));

const defaults = {
  enabled: false, start: 540, end: 1260, minimum: 2, maximum: 4,
  timezone: 'Asia/Shanghai', revision: 0, receiver: null, thisDevice: false,
};

beforeEach(() => {
  jest.clearAllMocks();
});

test('permission refusal restores the last saved switch state', async () => {
  (loadSettings as jest.Mock).mockResolvedValue(defaults);
  (applySettings as jest.Mock).mockRejectedValueOnce(new Error('系统设置中未授权'));
  const screen = render(<ReminderSettingsScreen />);
  await screen.findByDisplayValue('09:00');
  fireEvent(screen.getByLabelText('记录提醒开关'), 'valueChange', true);
  await screen.findByText('系统设置中未授权');
  expect(screen.getByLabelText('记录提醒开关').props.value).toBe(false);
});

test('auto-saves the daily window and claims this device when enabling without a receiver', async () => {
  (loadSettings as jest.Mock).mockResolvedValue(defaults);
  (applySettings as jest.Mock).mockResolvedValue({ ...defaults, enabled: true, receiver: 'this-device', thisDevice: true });
  const screen = render(<ReminderSettingsScreen />);
  await screen.findByDisplayValue('09:00');
  fireEvent(screen.getByLabelText('记录提醒开关'), 'valueChange', true);
  await screen.findByText('本机接收');
  expect(applySettings).toHaveBeenCalledWith(expect.objectContaining({ enabled: true, start: 540, end: 1260 }), true);
});

test('second device shows active-elsewhere notice and updates timezone on takeover', async () => {
  const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  (loadSettings as jest.Mock).mockResolvedValue({
    ...defaults, enabled: true, timezone: 'America/New_York', receiver: 'other-phone', thisDevice: false,
  });
  (applySettings as jest.Mock).mockResolvedValue({
    ...defaults, enabled: true, timezone: localZone, receiver: 'this-phone', thisDevice: true,
  });
  const screen = render(<ReminderSettingsScreen />);
  await screen.findByText('其他设备接收中');
  expect(screen.getByText('America/New_York')).toBeTruthy();
  fireEvent.press(screen.getByText('改为在本机接收'));
  await waitFor(() => expect(applySettings).toHaveBeenCalledWith(expect.objectContaining({ enabled: true }), true));
  await screen.findByText('本机接收');
  expect(screen.getByText(localZone)).toBeTruthy();
});
