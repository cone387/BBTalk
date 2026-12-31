import { useState, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  login,
  loginWithCode,
  sendEmailCode,
  register,
  resetPassword,
  getAuthPolicy,
  type AuthPolicy,
} from '../services/auth';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Icon from '../components/ui/Icon';
import { BrandMark } from '../components/AppBrand';
import { getPublicSetting, MIIT_BEIAN_URL } from '../config';

const REMEMBER_EMAIL_KEY = 'bbtalk_remember_email';
const SAVED_EMAIL_KEY = 'bbtalk_saved_email';
const PRIVACY_STATE_KEY = 'bbtalk_privacy_mode';
const PRIVACY_TIMESTAMP_KEY = 'bbtalk_privacy_timestamp';

type AuthMode = 'login' | 'register' | 'reset';
type LoginMethod = 'password' | 'code';

const SELF_HOST_DOCKER_CMD = 'docker run -d --name bbtalk -p 4010:4010 -v bbtalk_data:/app/data ghcr.io/cone387/bbtalk:latest';

function requestedAuthMode(search: string): AuthMode {
  return new URLSearchParams(search).get('mode') === 'register' ? 'register' : 'login';
}

function loginDestination() {
  const next = new URLSearchParams(window.location.search).get('next');
  return next?.startsWith('/desktop/authorize?') ? next : '/';
}

export default function LoginPage() {
  const { search } = useLocation();
  const requestedRegister = requestedAuthMode(search) === 'register';
  const [mode, setMode] = useState<AuthMode>(() => requestedAuthMode(search));
  const [loginMethod, setLoginMethod] = useState<LoginMethod>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [code, setCode] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sendingCode, setSendingCode] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [rememberEmail, setRememberEmail] = useState(true);

  const [policy, setPolicy] = useState<AuthPolicy | null>(null);
  const [policyError, setPolicyError] = useState(false);
  const [policyAttempt, setPolicyAttempt] = useState(0);
  const submitting = useRef(false);
  const mounted = useRef(true);
  const redirectTimer = useRef<number | null>(null);

  const registrationEnabled = policy ? policy.registration_enabled : null;
  const emailCodeEnabled = policy?.email_code_enabled === true;
  const emailVerificationRequired = policy?.email_verification_required === true;
  const passwordRecoveryEnabled = policy?.password_recovery_enabled === true;
  const strictUnconfigured = Boolean(policy && !policy.email_code_enabled && policy.email_verification_required);
  const showCodeRow = (mode === 'login' && loginMethod === 'code')
    || (mode === 'register' && emailCodeEnabled && emailVerificationRequired)
    || mode === 'reset';
  const showPasswordRow = (mode === 'login' && loginMethod === 'password') || mode === 'register' || mode === 'reset';

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (redirectTimer.current !== null) window.clearTimeout(redirectTimer.current);
    };
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown(prev => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  useEffect(() => {
    const controller = new AbortController();
    getAuthPolicy(controller.signal).then(loaded => {
      if (controller.signal.aborted) return;
      setPolicy(loaded);
      if (!loaded.registration_enabled) setMode('login');
      if (!loaded.email_code_enabled) setLoginMethod('password');
    }).catch(() => {
      if (!controller.signal.aborted) setPolicyError(true);
    });
    return () => controller.abort();
  }, [policyAttempt]);

  // 初始化时读取保存的邮箱
  useEffect(() => {
    const remembered = localStorage.getItem(REMEMBER_EMAIL_KEY) !== 'false';
    setRememberEmail(remembered);
    if (remembered) {
      setEmail(localStorage.getItem(SAVED_EMAIL_KEY) || '');
    }
  }, []);

  const persistRememberedEmail = (normalizedEmail: string) => {
    if (rememberEmail) {
      localStorage.setItem(REMEMBER_EMAIL_KEY, 'true');
      localStorage.setItem(SAVED_EMAIL_KEY, normalizedEmail);
    } else {
      localStorage.setItem(REMEMBER_EMAIL_KEY, 'false');
      localStorage.removeItem(SAVED_EMAIL_KEY);
    }
  };

  const completeAuthentication = (message: string) => {
    localStorage.removeItem(PRIVACY_STATE_KEY);
    localStorage.removeItem(PRIVACY_TIMESTAMP_KEY);
    localStorage.setItem('bbtalk_last_activity', String(Date.now()));
    try { sessionStorage.setItem('bbtalk_privacy_unlocked_session', '1'); } catch { /* ignore */ }
    setSuccess(message);
    redirectTimer.current = window.setTimeout(() => {
      window.location.href = loginDestination();
    }, 800);
  };

  const switchMode = (nextMode: AuthMode, keepSuccess = false) => {
    setMode(nextMode);
    setShowPassword(false);
    setError(null);
    if (!keepSuccess) setSuccess(null);
    setCooldown(0);
    setCode('');
    setConfirmPassword('');
    if (nextMode !== 'login') setPassword('');
  };

  const handleSendCode = async () => {
    if (sendingCode || cooldown > 0 || loading) return;
    setError(null);
    setSuccess(null);
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setError('请输入邮箱');
      document.getElementById('email')?.focus();
      return;
    }
    const purpose = mode === 'register' ? 'register' : mode === 'reset' ? 'reset_password' : 'login';
    setSendingCode(true);
    try {
      const result = await sendEmailCode(normalizedEmail, purpose);
      if (!mounted.current) return;
      if (result.success) {
        setCooldown(result.cooldownSeconds || 60);
        setSuccess(result.message || '验证码已发送，请查收邮件');
      } else {
        if (result.retryAfter) setCooldown(result.retryAfter);
        setError(result.error || '验证码发送失败');
      }
    } finally {
      if (mounted.current) setSendingCode(false);
    }
  };

  const validateSubmission = (normalizedEmail: string, trimmedCode: string): string | null => {
    if (mode === 'login' && loginMethod === 'password') {
      if (!normalizedEmail || !password) {
        document.getElementById(!normalizedEmail ? 'email' : 'password')?.focus();
        return '请输入邮箱和密码';
      }
      return null;
    }
    if (mode === 'login') {
      if (!normalizedEmail || !trimmedCode) {
        document.getElementById(!normalizedEmail ? 'email' : 'code')?.focus();
        return '请输入邮箱和验证码';
      }
      return null;
    }
    if (mode === 'register') {
      if (registrationEnabled !== true) return '当前服务未开放注册，请联系管理员';
      if (strictUnconfigured) return '当前服务要求邮箱验证，但尚未配置邮件发送，暂无法注册';
      if (!normalizedEmail || !password) {
        document.getElementById(!normalizedEmail ? 'email' : 'password')?.focus();
        return '请输入邮箱和密码';
      }
      if (emailVerificationRequired && !trimmedCode) {
        document.getElementById('code')?.focus();
        return '请输入邮箱验证码';
      }
      if (password !== confirmPassword) {
        document.getElementById('confirmPassword')?.focus();
        return '两次输入的密码不一致';
      }
      return null;
    }
    if (!normalizedEmail || !trimmedCode || !password) {
      document.getElementById(!normalizedEmail ? 'email' : !trimmedCode ? 'code' : 'password')?.focus();
      return '请填写邮箱、验证码和新密码';
    }
    if (password !== confirmPassword) {
      document.getElementById('confirmPassword')?.focus();
      return '两次输入的密码不一致';
    }
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting.current) return;
    setError(null);
    setSuccess(null);

    const normalizedEmail = email.trim().toLowerCase();
    const trimmedCode = code.trim();
    const validationError = validateSubmission(normalizedEmail, trimmedCode);
    if (validationError) {
      setError(validationError);
      return;
    }

    submitting.current = true;
    setLoading(true);
    try {
      if (mode === 'login') {
        const result = loginMethod === 'password'
          ? await login(normalizedEmail, password)
          : await loginWithCode(normalizedEmail, trimmedCode);
        if (!mounted.current) return;
        if (result.success) {
          persistRememberedEmail(normalizedEmail);
          completeAuthentication('登录成功！');
        } else {
          setError(result.error || '登录失败');
        }
      } else if (mode === 'register') {
        const result = await register({
          email: normalizedEmail,
          password,
          ...(emailVerificationRequired ? { code: trimmedCode } : {}),
          display_name: displayName.trim() || undefined,
        });
        if (!mounted.current) return;
        if (result.success) {
          completeAuthentication('注册成功！');
        } else {
          setError(result.error || '注册失败');
        }
      } else {
        const result = await resetPassword({
          email: normalizedEmail,
          code: trimmedCode,
          new_password: password,
        });
        if (!mounted.current) return;
        if (result.success) {
          setLoginMethod('password');
          setPassword('');
          switchMode('login', true);
          setSuccess(result.message || '密码已重置，请使用新密码登录');
        } else {
          setError(result.error || '重置密码失败');
        }
      }
    } catch (err) {
      if (!mounted.current) return;
      console.error('[Login] 错误:', err);
      setError('操作失败，请稍后重试');
    } finally {
      if (mounted.current && redirectTimer.current === null) {
        submitting.current = false;
        setLoading(false);
      }
    }
  };

  const siteName = getPublicSetting('VITE_SITE_NAME');
  const siteIcp = getPublicSetting('VITE_SITE_ICP').trim();
  const headingTitle = mode === 'login' ? `登录 ${siteName}` : mode === 'register' ? `注册 ${siteName}` : '找回密码';
  const headingSubtitle = mode === 'login'
    ? '继续记录你的想法。'
    : mode === 'register'
      ? '创建账户，开始你的第一条记录。'
      : '通过邮箱验证码重置登录密码。';

  return (
    <div className="app-page auth-layout !py-6">
      <main className="auth-panel">
        <section aria-labelledby="auth-title">
          <div className="auth-heading !mb-6">
            <BrandMark className="h-10 w-10 drop-shadow-sm" gradientId="login-brand-coral" />
            <h1 id="auth-title" className="!mt-4">{headingTitle}</h1>
            <p>{headingSubtitle}</p>
          </div>
          {mode === 'login' && emailCodeEnabled && (
            <div className="mb-5 grid grid-cols-2 gap-2 rounded-xl bg-gray-100 p-1">
              <button
                type="button"
                aria-pressed={loginMethod === 'password'}
                disabled={loading}
                onClick={() => { setLoginMethod('password'); setError(null); setSuccess(null); }}
                className={`min-h-11 rounded-lg text-sm font-medium transition-colors ${
                  loginMethod === 'password' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                密码登录
              </button>
              <button
                type="button"
                aria-pressed={loginMethod === 'code'}
                disabled={loading}
                onClick={() => { setLoginMethod('code'); setShowPassword(false); setError(null); setSuccess(null); }}
                className={`min-h-11 rounded-lg text-sm font-medium transition-colors ${
                  loginMethod === 'code' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                验证码登录
              </button>
            </div>
          )}
          <form onSubmit={handleSubmit} className="space-y-5" aria-describedby={error ? 'auth-error' : undefined}>
            {mode === 'register' && strictUnconfigured && (
              <p role="status" className="rounded-xl bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-800">
                当前服务要求邮箱验证，但尚未配置邮件发送（SMTP），暂无法注册，请联系管理员。
              </p>
            )}
            <Input
              id="email"
              name="email"
              label="邮箱"
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="请输入邮箱"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              disabled={loading}
            />
            {showCodeRow && (
              <div className="flex items-end gap-2">
                <div className="min-w-0 flex-1">
                  <Input
                    id="code"
                    name="code"
                    label="验证码"
                    value={code}
                    onChange={e => setCode(e.target.value)}
                    placeholder="请输入 6 位验证码"
                    inputMode="numeric"
                    maxLength={6}
                    autoComplete="one-time-code"
                    disabled={loading}
                  />
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={loading || sendingCode || cooldown > 0}
                  onClick={handleSendCode}
                  className="min-h-12 shrink-0 whitespace-nowrap"
                >
                  {sendingCode ? '发送中...' : cooldown > 0 ? `${cooldown}s 后重试` : '获取验证码'}
                </Button>
              </div>
            )}
            {showPasswordRow && (
              <Input
                id="password"
                name="password"
                label={mode === 'reset' ? '新密码' : '密码'}
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder={mode === 'login' ? '请输入密码' : mode === 'reset' ? '请输入新密码（至少 8 位，不能为纯数字）' : '请输入密码（至少 8 位，不能为纯数字）'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                disabled={loading}
                suffix={
                  <button
                    type="button"
                    aria-label={showPassword ? '隐藏密码' : '显示密码'}
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword(value => !value)}
                    disabled={loading}
                    className="app-icon-button !min-h-10 !min-w-10 disabled:opacity-50"
                  >
                    <Icon className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      {showPassword
                        ? <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                        : <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0zM2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />}
                    </Icon>
                  </button>
                }
              />
            )}
            {(mode === 'register' || mode === 'reset') && (
              <Input
                id="confirmPassword"
                name="confirmPassword"
                label={mode === 'reset' ? '确认新密码' : '确认密码'}
                type="password"
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                placeholder={mode === 'reset' ? '请再次输入新密码' : '请再次输入密码'}
                autoComplete="new-password"
                disabled={loading}
              />
            )}
            {mode === 'login' && (
              <div className="flex items-center justify-between gap-3">
                <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2.5 text-sm text-gray-600">
                  <input
                    type="checkbox"
                    checked={rememberEmail}
                    onChange={e => setRememberEmail(e.target.checked)}
                    disabled={loading}
                    className="app-checkbox"
                  />
                  记住邮箱
                </label>
                {emailCodeEnabled && passwordRecoveryEnabled && (
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={loading}
                    onClick={() => switchMode('reset')}
                    className="px-2 theme-primary-text hover:opacity-80"
                  >
                    忘记密码？
                  </Button>
                )}
              </div>
            )}
            {mode === 'register' && (
              <Input
                id="displayName"
                name="displayName"
                label="昵称（可选）"
                value={displayName}
                onChange={e => setDisplayName(e.target.value)}
                placeholder="请输入昵称"
                autoComplete="nickname"
                disabled={loading}
              />
            )}
            {error && (
              <p id="auth-error" role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm leading-6 text-red-700">
                {error}
              </p>
            )}
            {success && (
              <p role="status" className="rounded-xl bg-green-50 px-4 py-3 text-sm leading-6 text-green-800">
                {success}
              </p>
            )}
            <Button
              type="submit"
              size="large"
              loading={loading}
              disabled={mode === 'register' && strictUnconfigured}
              className="w-full"
            >
              {loading ? '处理中...' : mode === 'login' ? '登录' : mode === 'register' ? '注册' : '重置密码'}
            </Button>
          </form>
          <div className="mt-6 border-t border-gray-100 pt-4">
            <Link to="/about" className="mb-2 flex min-h-11 items-center justify-center rounded-lg text-sm theme-primary-text hover:underline">
              了解 BBTalk · 产品介绍
            </Link>
            {mode === 'reset' && (
              <div className="flex justify-center text-sm">
                <Button
                  type="button"
                  variant="ghost"
                  disabled={loading}
                  onClick={() => switchMode('login')}
                  className="px-2 theme-primary-text hover:opacity-80"
                >
                  返回登录
                </Button>
              </div>
            )}
            {mode !== 'reset' && (registrationEnabled === true || mode === 'register') && (
              <div className="flex flex-wrap items-center justify-center gap-x-1 text-sm">
                <span className="text-gray-500">{mode === 'login' ? '还没有账户？' : '已有账户？'}</span>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={loading}
                  onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
                  className="px-2 theme-primary-text hover:opacity-80"
                >
                  {mode === 'login' ? '创建新账户' : '登录已有账户'}
                </Button>
              </div>
            )}
            {mode !== 'reset' && registrationEnabled === true && (
              <div
                className="mt-3 rounded-xl border px-3.5 py-3 text-xs leading-5"
                style={{
                  background: 'var(--color-subtle)',
                  borderColor: 'var(--color-line)',
                  color: 'var(--color-muted)',
                }}
              >
                <p>
                  <strong className="font-medium" style={{ color: 'var(--color-ink-secondary)' }}>官方 / 当前实例注册：</strong>
                  在此直接创建账户并同步记录（数据保存在当前站点，如 bbtalk.space）。
                </p>
                <p className="mt-1">
                  <strong className="font-medium" style={{ color: 'var(--color-ink-secondary)' }}>自托管服务器地址：</strong>
                  已有自建实例请在手机或桌面客户端填写你的服务器地址；
                  <Link to="/deploy" className="font-medium hover:underline" style={{ color: 'var(--color-primary-text)' }}>
                    单容器 Docker 部署 →
                  </Link>
                </p>
              </div>
            )}
            {mode === 'login' && registrationEnabled === false && (
              <div
                className="mt-2 rounded-xl border px-3.5 py-3 text-sm leading-6"
                style={{
                  background: 'var(--color-subtle)',
                  borderColor: 'var(--color-line)',
                  color: 'var(--color-muted)',
                }}
              >
                <p className="font-medium" style={{ color: 'var(--color-ink-secondary)' }}>当前服务未开放注册，请联系管理员</p>
                <p className="mt-1 text-xs leading-5">
                  {requestedRegister
                    ? '已为你切换至登录；如需独立账号，可用一行 Docker 命令单容器自托管。'
                    : '如需独立私人空间，支持一行 Docker 命令单容器自托管，开源免费。'}
                </p>
                <pre
                  className="mt-2 overflow-x-auto rounded-lg px-2.5 py-2 font-mono text-[11px] leading-4"
                  style={{ background: '#0B0B0E', color: '#34D399' }}
                >
                  <code>{SELF_HOST_DOCKER_CMD}</code>
                </pre>
                <Link
                  to="/deploy"
                  className="mt-2 inline-flex min-h-9 items-center text-xs font-medium hover:underline"
                  style={{ color: 'var(--color-primary-text)' }}
                >
                  查看单容器自托管部署指南 →
                </Link>
              </div>
            )}
            {policyError && (
              <div role="status" className="text-sm leading-6 text-gray-600">
                <p>无法读取注册设置，已有账户可继续登录。</p>
                <Button
                  type="button"
                  variant="ghost"
                  className="mt-1 px-0 theme-primary-text"
                  onClick={() => {
                    setPolicyError(false);
                    setPolicyAttempt(value => value + 1);
                  }}
                >
                  重试读取注册设置
                </Button>
              </div>
            )}
            {registrationEnabled === null && !policyError && (
              <p role="status" className="py-2 text-sm text-gray-500">正在读取注册设置…</p>
            )}
            {siteIcp && (
              <p className="mt-3 text-center text-xs" style={{ color: 'var(--color-faint)' }}>
                <a
                  href={MIIT_BEIAN_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[var(--color-primary-text)] hover:underline"
                >
                  {siteIcp}
                </a>
              </p>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
