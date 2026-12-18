import { apiErrorMessage } from '../shared/apiErrorMessage';
import { createServer } from 'node:http';
import { randomBytes, createHash } from 'node:crypto';
import { shell } from 'electron';
import { acceptTokens, beginLogin, normalizeServer, getApiUrl, getSessionGeneration } from './auth';
import { addAppLog } from './logger';
import { desktopFetch } from './http';

let cancelPending: (() => void) | undefined;
export function cancelBrowserLogin() { cancelPending?.(); }

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderCallbackPage(kind: 'success' | 'info' | 'error', title: string, detail: string): string {
  const accent = kind === 'success' ? '#10b981' : kind === 'error' ? '#ef4444' : '#3b82f6';
  const symbol = kind === 'success' ? '✓' : kind === 'error' ? '!' : 'i';
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(title)} - BBTalk</title>
  <style>
    :root { color-scheme: light dark; }
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif; background: #f8fafc; color: #0f172a; }
    @media (prefers-color-scheme: dark) {
      body { background: #0f172a; color: #f8fafc; }
      .card { background: #1e293b; border-color: #334155; }
      .desc { color: #94a3b8; }
    }
    .card { width: min(380px, calc(100vw - 32px)); padding: 28px 24px; border-radius: 16px; background: #ffffff; border: 1px solid #e2e8f0; box-shadow: 0 12px 32px rgba(15, 23, 42, 0.08); text-align: center; }
    .badge { width: 44px; height: 44px; margin: 0 auto 14px; border-radius: 50%; display: grid; place-items: center; font-size: 20px; font-weight: 700; color: #ffffff; background: ${accent}; }
    h1 { margin: 0 0 8px; font-size: 18px; font-weight: 600; }
    .desc { margin: 0; font-size: 13.5px; line-height: 1.6; color: #475569; }
  </style>
</head>
<body>
  <main class="card">
    <div class="badge" aria-hidden="true">${symbol}</div>
    <h1>${escapeHtml(title)}</h1>
    <p class="desc">${escapeHtml(detail)}</p>
  </main>
</body>
</html>`;
}

export async function browserLogin(serverUrl = getApiUrl()): Promise<{ ok: boolean; error?: string }> {
  cancelBrowserLogin();
  let apiUrl: string;
  try { apiUrl = normalizeServer(serverUrl); } catch { return { ok: false, error: '服务器地址无效' }; }
  const generation = beginLogin();
  const verifier = randomBytes(32).toString('base64url');
  const state = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  return new Promise(resolve => {
    let finished = false;
    let exchanging = false;
    let redirectUri = '';
    const controller = new AbortController();
    const finish = (result: { ok: boolean; error?: string }) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer); controller.abort();
      server.close(); server.closeAllConnections();
      if (cancelPending === cancel) cancelPending = undefined;
      resolve(result);
    };
    const cancel = () => finish({ ok: false, error: '已取消浏览器登录' });
    cancelPending = cancel;
    const server = createServer(async (req, res) => {
      const url = new URL(req.url || '/', redirectUri);
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      if (req.method !== 'GET' || url.pathname !== '/callback' || url.searchParams.get('state') !== state || req.headers.host !== new URL(redirectUri).host) {
        res.writeHead(400); res.end(renderCallbackPage('error', '无效的授权回调', '请返回 BBTalk 桌面端重新发起登录。')); return;
      }
      if (exchanging) { res.writeHead(409); res.end(renderCallbackPage('info', '正在完成登录', '请稍候，登录完成后返回 BBTalk 即可。')); return; }
      if (url.searchParams.has('error')) { res.end(renderCallbackPage('info', '已取消授权', '本次登录已取消，可以关闭此页面返回 BBTalk。')); setImmediate(cancel); return; }
      const code = url.searchParams.get('code');
      if (!code || !/^[A-Za-z0-9_-]{43}$/.test(code)) { res.writeHead(400); res.end(renderCallbackPage('error', '授权码无效', '请返回 BBTalk 桌面端重新发起登录。')); return; }
      exchanging = true;
      try {
        const response = await desktopFetch(`${apiUrl}/api/v1/bbtalk/auth/desktop/exchange`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code, code_verifier: verifier, redirect_uri: redirectUri }),
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20_000)]),
        });
        const data = await response.json().catch(() => ({}));
        if (finished) return;
        if (!response.ok) throw new Error(apiErrorMessage(data, '授权失败，请重新发起登录'));
        if (generation !== getSessionGeneration()) throw new Error('会话已改变，请重新登录');
        acceptTokens(
          {
            access: data.access,
            refresh: data.refresh,
            email: data.email,
            display_name: data.display_name,
          },
          apiUrl,
          generation,
        );
        res.end(renderCallbackPage('success', '登录成功', '已连接 BBTalk 桌面端，可以关闭此页面返回应用。'));
        setImmediate(() => finish({ ok: true }));
      } catch (error) {
        const msg = error instanceof Error ? error.message : '授权失败';
        console.error('[BrowserAuth] exchange failed:', msg, error);
        addAppLog('error', `浏览器授权登录失败：${msg}`);
        res.end(renderCallbackPage('error', '登录未完成', `${msg}，请返回 BBTalk 桌面端重试。`));
        setImmediate(() => finish({ ok: false, error: msg }));
      }
    });
    const timer = setTimeout(() => finish({ ok: false, error: '等待授权超时，请重新登录' }), 5 * 60_000);
    server.on('error', () => finish({ ok: false, error: '无法建立本地授权回调，请重试' }));
    server.listen(0, '127.0.0.1', async () => {
      const address = server.address();
      if (!address || typeof address === 'string' || finished) return;
      redirectUri = `http://127.0.0.1:${address.port}/callback`;
      const url = new URL('/desktop/authorize', apiUrl);
      url.search = new URLSearchParams({ redirect_uri: redirectUri, code_challenge: challenge, code_challenge_method: 'S256', state }).toString();
      try { await shell.openExternal(url.toString()); }
      catch { finish({ ok: false, error: '无法打开浏览器，请检查默认浏览器设置' }); }
    });
  });
}
