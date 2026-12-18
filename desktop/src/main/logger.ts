/**
 * 主进程统一日志缓存与持久化（供设置页「日志」查看、复制与导出诊断报告）。
 */
import { app, BrowserWindow } from 'electron';
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { LogEntry } from '../shared/ipc-types';

const MAX_LOGS = 200;
const MAX_LOG_FILE_BYTES = 512 * 1024;
const logs: LogEntry[] = [];
let hydrated = false;

function resolveLogFilePath(): string | null {
  try {
    if (!app || typeof app.getPath !== 'function') return null;
    const userData = app.getPath('userData');
    if (!userData) return null;
    return join(userData, 'logs', 'main.log');
  } catch {
    return null;
  }
}

function formatLine(entry: LogEntry): string {
  return `[${new Date(entry.timestamp).toISOString()}] [${entry.level.toUpperCase()}] ${entry.message.replace(/\r?\n/g, ' ')}`;
}

function parseLine(line: string): LogEntry | null {
  const match = /^\[([^\]]+)\]\s+\[(INFO|WARN|ERROR)\]\s+(.*)$/.exec(line.trim());
  if (!match) return null;
  const ts = Date.parse(match[1]);
  const level = match[2].toLowerCase() as LogEntry['level'];
  const message = match[3].trim();
  if (!Number.isFinite(ts) || !message) return null;
  return { timestamp: ts, level, message };
}

function rotateIfNeeded(filePath: string): void {
  try {
    if (!existsSync(filePath)) return;
    if (statSync(filePath).size < MAX_LOG_FILE_BYTES) return;
    const prevPath = join(dirname(filePath), 'main.prev.log');
    renameSync(filePath, prevPath);
  } catch {
    // Best-effort rotation; ignore filesystem errors.
  }
}

function appendToFile(entry: LogEntry): void {
  const filePath = resolveLogFilePath();
  if (!filePath) return;
  try {
    mkdirSync(dirname(filePath), { recursive: true });
    rotateIfNeeded(filePath);
    appendFileSync(filePath, `${formatLine(entry)}\n`, 'utf8');
  } catch {
    // Ignore disk errors so logging never crashes the app.
  }
}

export function initPersistentLogger(): void {
  if (hydrated) return;
  hydrated = true;
  const filePath = resolveLogFilePath();
  if (!filePath) return;
  try {
    if (!existsSync(filePath)) return;
    const lines = readFileSync(filePath, 'utf8').split(/\r?\n/);
    const restored: LogEntry[] = [];
    for (const line of lines) {
      const parsed = parseLine(line);
      if (parsed) restored.push(parsed);
    }
    if (restored.length > 0) {
      const merged = [...restored.slice(-MAX_LOGS), ...logs];
      logs.splice(0, logs.length, ...merged.slice(-MAX_LOGS));
    }
  } catch {
    // Ignore corrupt or inaccessible log file.
  }
}

function broadcast() {
  const snapshot = [...logs];
  try {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) win.webContents.send('logs:changed', snapshot);
    }
  } catch {
    // Tests or headless environments may mock BrowserWindow partially.
  }
}

export function addAppLog(level: LogEntry['level'], message: string): void {
  const text = String(message || '').trim();
  if (!text) return;
  const entry: LogEntry = { timestamp: Date.now(), level, message: text };
  logs.push(entry);
  if (logs.length > MAX_LOGS) logs.splice(0, logs.length - MAX_LOGS);
  appendToFile(entry);
  broadcast();
}

export function getAppLogs(): LogEntry[] {
  initPersistentLogger();
  return [...logs];
}

export function clearAppLogs(): void {
  logs.length = 0;
  const filePath = resolveLogFilePath();
  if (filePath) {
    try {
      if (existsSync(filePath)) writeFileSync(filePath, '', 'utf8');
    } catch {
      // Ignore disk errors.
    }
  }
  broadcast();
}

export function formatDiagnosticsReport(version: string): string {
  const entries = getAppLogs();
  const header = [
    'BBTalk Desktop 诊断日志',
    `生成时间: ${new Date().toISOString()}`,
    `应用版本: ${version || 'unknown'}`,
    `运行环境: ${process.platform} (${process.arch})`,
    `分发模式: ${process.windowsStore ? 'Microsoft Store' : process.mas ? 'Mac App Store' : 'Standalone'}`,
    `日志条数: ${entries.length}`,
    '----------------------------------------',
  ];
  const body = entries.length > 0 ? entries.map(formatLine) : ['(暂无日志)'];
  return [...header, ...body, ''].join('\n');
}
