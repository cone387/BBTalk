import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const state = vi.hoisted(() => ({
  userDataDir: '',
}));

vi.mock('electron', () => ({
  app: { getPath: () => state.userDataDir },
  BrowserWindow: { getAllWindows: () => [] },
}));

beforeEach(() => {
  vi.resetModules();
  state.userDataDir = mkdtempSync(join(tmpdir(), 'bbtalk-logger-'));
});

afterEach(() => {
  if (state.userDataDir) {
    rmSync(state.userDataDir, { recursive: true, force: true });
    state.userDataDir = '';
  }
});

it('persists logs to disk and restores them on restart', async () => {
  const first = await import('../logger');
  first.addAppLog('info', '启动完成');
  first.addAppLog('error', '网络超时');

  const logFile = join(state.userDataDir, 'logs', 'main.log');
  const raw = readFileSync(logFile, 'utf8');
  expect(raw).toContain('[INFO] 启动完成');
  expect(raw).toContain('[ERROR] 网络超时');

  vi.resetModules();
  const second = await import('../logger');
  const restored = second.getAppLogs();
  expect(restored).toHaveLength(2);
  expect(restored[0].message).toBe('启动完成');
  expect(restored[1]).toMatchObject({ level: 'error', message: '网络超时' });

  const report = second.formatDiagnosticsReport('0.2.8');
  expect(report).toContain('BBTalk Desktop 诊断日志');
  expect(report).toContain('应用版本: 0.2.8');
  expect(report).toContain('[ERROR] 网络超时');

  second.clearAppLogs();
  expect(second.getAppLogs()).toHaveLength(0);
  expect(readFileSync(logFile, 'utf8')).toBe('');
});
