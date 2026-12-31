import { Fragment, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  getAuthPolicy,
  getLegalConsent,
  getRememberedEmail,
  login,
  loginAsDemo,
  loginWithCode,
  register,
  rememberEmail,
  resetPassword,
  sendEmailCode,
  setLegalConsent,
  type AuthPolicy,
} from '../services/auth';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Icon from '../components/ui/Icon';
import Modal from '../components/ui/Modal';
import { BrandMark } from '../components/AppBrand';
import { getPublicSetting, MIIT_BEIAN_URL } from '../config';
import { hydrateUserPreferences } from '../services/api/preferencesApi';

const PRIVACY_STATE_KEY = 'bbtalk_privacy_mode';
const PRIVACY_TIMESTAMP_KEY = 'bbtalk_privacy_timestamp';

type AuthMode = 'login' | 'register' | 'reset';
type LoginMethod = 'password' | 'code';
type PendingConsentAction = 'submit' | 'send_code' | null;

function loginDestination() {
  const next = new URLSearchParams(window.location.search).get('next');
  return next?.startsWith('/desktop/authorize?') ? next : '/';
}

function PasswordVisibilityToggle({
  visible,
  disabled,
  labelShow = '显示密码',
  labelHide = '隐藏密码',
  onToggle,
}: {
  visible: boolean;
  disabled: boolean;
  labelShow?: string;
  labelHide?: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={visible ? labelHide : labelShow}
      aria-pressed={visible}
      onClick={onToggle}
      disabled={disabled}
      className="app-icon-button !min-h-10 !min-w-10 disabled:opacity-50"
    >
      <Icon className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        {visible
          ? <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
          : <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0zM2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />}
      </Icon>
    </button>
  );
}

export default function LoginPage() {
  const [rememberedEmail, setRememberedEmail] = useState(() => getRememberedEmail());
  const [mode, setMode] = useState<AuthMode>('login');
  const [loginMethod, setLoginMethod] = useState<LoginMethod>('password');
  const [email, setEmail] = useState(() => rememberedEmail);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [code, setCode] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [registerCodeSent, setRegisterCodeSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [sendingCode, setSendingCode] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [agreedLegal, setAgreedLegal] = useState(() => getLegalConsent());
  const [consentModalOpen, setConsentModalOpen] = useState(false);
  const [pendingConsentAction, setPendingConsentAction] = useState<PendingConsentAction>(null);

  const [policy, setPolicy] = useState<AuthPolicy | null>(null);
  const [policyError, setPolicyError] = useState(false);
  const [policyAttempt, setPolicyAttempt] = useState(0);
  const submitting = useRef(false);
  const mounted = useRef(true);
  const redirectTimer = useRef<number | null>(null);

  const registrationEnabled = policy ? policy.registration_enabled : null;
  const demoLoginEnabled = policy?.demo_login_enabled === true;
  const emailCodeEnabled = policy?.email_code_enabled === true;
  const emailVerificationRequired = policy?.email_verification_required === true;
  const passwordRecoveryEnabled = policy?.password_recovery_enabled === true;
  const strictUnconfigured = Boolean(policy && !policy.email_code_enabled && policy.email_verification_required);
  const registerRequiresCode = mode === 'register' && emailCodeEnabled && emailVerificationRequired;
  const isRegisterStepOne = registerRequiresCode && !registerCodeSent;
  const showCodeRow = (mode === 'login' && loginMethod === 'code')
    || (registerRequiresCode && registerCodeSent)
    || mode === 'reset';
  const showPasswordRow = (mode === 'login' && loginMethod === 'password') || mode === 'register' || mode === 'reset';
  const busy = loading || sendingCode || demoLoading;

  // 仅在 rememberedEmail 自身变化时同步，用户主动清空邮箱时绝不强行回填。
  useEffect(() => {
    if (rememberedEmail) {
      setEmail(rememberedEmail);
    }
  }, [rememberedEmail]);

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

  const persistRememberedEmail = (normalizedEmail: string) => {
    rememberEmail(normalizedEmail);
    setRememberedEmail(normalizedEmail);
  };

  const updateLegalConsent = (agreed: boolean) => {
    setAgreedLegal(agreed);
    setLegalConsent(agreed);
  };

  const completeAuthentication = (message: string) => {
    localStorage.removeItem(PRIVACY_STATE_KEY);
    localStorage.removeItem(PRIVACY_TIMESTAMP_KEY);
    localStorage.setItem('bbtalk_last_activity', String(Date.now()));
    try { sessionStorage.setItem('bbtalk_privacy_unlocked_session', '1'); } catch { /* ignore */ }
    // 登录成功后在跳转前预拉取云端主题与防窥偏好并写入本地存储（不闪烁当前登录页），
    // 确保无痕/新设备进入首页时从首帧即按账号主题渲染。
    void hydrateUserPreferences({ force: true, notify: false });
    setSuccess(message);
    redirectTimer.current = window.setTimeout(() => {
      window.location.href = loginDestination();
    }, 800);
  };

  const switchMode = (nextMode: AuthMode, keepSuccess = false) => {
    setMode(nextMode);
    setShowPassword(false);
    setShowConfirmPassword(false);
    setRegisterCodeSent(false);
    setError(null);
    if (!keepSuccess) setSuccess(null);
    setCooldown(0);
    setCode('');
    setConfirmPassword('');
    if (nextMode !== 'login') setPassword('');
  };

  const switchLoginMethod = (nextMethod: LoginMethod) => {
    setLoginMethod(nextMethod);
    setShowPassword(false);
    setError(null);
    setSuccess(null);
    setCode('');
  };

  const handleEmailChange = (value: string) => {
    setEmail(value);
    if (cooldown > 0) setCooldown(0);
    if (registerCodeSent) {
      setRegisterCodeSent(false);
      setCode('');
      setSuccess(null);
    } else if ((mode === 'login' && loginMethod === 'code') || mode === 'reset') {
      if (code) setCode('');
      if (success) setSuccess(null);
    }
  };

  const handlePasswordChange = (value: string) => {
    setPassword(value);
    if (mode === 'register' && registerCodeSent) {
      setRegisterCodeSent(false);
      setCode('');
      setSuccess(null);
    }
  };

  const validateRegisterPassword = (): string | null => {
    if (!password) {
      document.getElementById('password')?.focus();
      return '请输入邮箱和密码';
    }
    if (password.length < 8) {
      document.getElementById('password')?.focus();
      return '密码长度至少需要 8 位';
    }
    if (/^\d+$/.test(password)) {
      document.getElementById('password')?.focus();
      return '密码不能为纯数字，请使用至少 8 位的复杂密码';
    }
    return null;
  };

  const validateSendCode = (normalizedEmail: string): string | null => {
    if (mode === 'register') {
      if (registrationEnabled !== true) return '当前服务未开放注册，请联系管理员';
      if (strictUnconfigured) return '当前服务要求邮箱验证，但尚未配置邮件发送，暂无法注册';
      if (!normalizedEmail) {
        document.getElementById('email')?.focus();
        return '请输入邮箱';
      }
      return validateRegisterPassword();
    }
    if (!normalizedEmail) {
      document.getElementById('email')?.focus();
      return '请输入邮箱';
    }
    return null;
  };

  const executeSendCode = async (normalizedEmail: string) => {
    if (sendingCode || cooldown > 0 || loading) return;
    const purpose = mode === 'register' ? 'register' : mode === 'reset' ? 'reset_password' : 'login';
    persistRememberedEmail(normalizedEmail);
    setSendingCode(true);
    try {
      const result = await sendEmailCode(normalizedEmail, purpose);
      if (!mounted.current) return;
      if (result.success) {
        setCooldown(result.cooldownSeconds || 60);
        setSuccess(result.message || '验证码已发送，请查收邮件');
        if (mode === 'register') {
          setRegisterCodeSent(true);
          window.setTimeout(() => {
            if (mounted.current) document.getElementById('code')?.focus();
          }, 0);
        }
      } else {
        if (result.retryAfter) setCooldown(result.retryAfter);
        setError(result.error || '验证码发送失败');
      }
    } catch (err) {
      if (!mounted.current) return;
      console.error('[Login] 发送验证码错误:', err);
      setError('操作失败，请稍后重试');
    } finally {
      if (mounted.current) setSendingCode(false);
    }
  };

  const handleSendCode = async (consentGranted = agreedLegal) => {
    if (sendingCode || cooldown > 0 || loading) return;
    setError(null);
    setSuccess(null);
    const normalizedEmail = email.trim().toLowerCase();
    const validationError = validateSendCode(normalizedEmail);
    if (validationError) {
      setError(validationError);
      return;
    }
    if (!consentGranted) {
      setPendingConsentAction('send_code');
      setConsentModalOpen(true);
      return;
    }
    await executeSendCode(normalizedEmail);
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
      const passwordError = validateRegisterPassword();
      if (passwordError) return passwordError;
      if (emailVerificationRequired && !trimmedCode) {
        document.getElementById('code')?.focus();
        return '请输入邮箱验证码';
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

  const executeSubmit = async (normalizedEmail: string, trimmedCode: string) => {
    if (submitting.current) return;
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
        persistRememberedEmail(normalizedEmail);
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
          persistRememberedEmail(normalizedEmail);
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

  const submitForm = async (consentGranted = agreedLegal) => {
    if (submitting.current || sendingCode) return;
    if (isRegisterStepOne) {
      await handleSendCode(consentGranted);
      return;
    }

    setError(null);
    setSuccess(null);
    const normalizedEmail = email.trim().toLowerCase();
    const trimmedCode = code.trim();
    const validationError = validateSubmission(normalizedEmail, trimmedCode);
    if (validationError) {
      setError(validationError);
      return;
    }

    if (!consentGranted) {
      setPendingConsentAction('submit');
      setConsentModalOpen(true);
      return;
    }

    await executeSubmit(normalizedEmail, trimmedCode);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitForm();
  };

  const handleDemoLogin = async () => {
    if (submitting.current || sendingCode || demoLoading) return;
    setError(null);
    setSuccess(null);
    submitting.current = true;
    setDemoLoading(true);
    try {
      const result = await loginAsDemo();
      if (!mounted.current) return;
      if (result.success) {
        completeAuthentication('已进入 Demo 体验环境！');
      } else {
        setError(result.error || '体验登录失败');
      }
    } catch (err) {
      if (!mounted.current) return;
      console.error('[Login] Demo 登录错误:', err);
      setError('操作失败，请稍后重试');
    } finally {
      if (mounted.current && redirectTimer.current === null) {
        submitting.current = false;
        setDemoLoading(false);
      }
    }
  };

  const handleConsentCancel = () => {
    setConsentModalOpen(false);
    setPendingConsentAction(null);
  };

  const handleConsentContinue = () => {
    const action = pendingConsentAction;
    updateLegalConsent(true);
    setConsentModalOpen(false);
    setPendingConsentAction(null);
    if (action === 'send_code') {
      void handleSendCode(true);
    } else if (action === 'submit') {
      void submitForm(true);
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

  const submitLabel = isRegisterStepOne
    ? (sendingCode ? '发送中...' : cooldown > 0 ? `${cooldown}s 后重试` : '获取验证码')
    : loading
      ? '处理中...'
      : mode === 'login'
        ? '登录'
        : mode === 'register'
          ? '完成注册并登录'
          : '重置密码';

  const footerItems: Array<{ key: string; node: React.ReactNode }> = [];
  if (mode === 'login') {
    if (registrationEnabled === true) {
      footerItems.push({
        key: 'register',
        node: (
          <button
            type="button"
            disabled={busy}
            onClick={() => switchMode('register')}
            className="auth-footer-link"
          >
            注册账号
          </button>
        ),
      });
    }
    if (emailCodeEnabled && passwordRecoveryEnabled) {
      footerItems.push({
        key: 'reset',
        node: (
          <button
            type="button"
            disabled={busy}
            onClick={() => switchMode('reset')}
            className="auth-footer-link"
          >
            忘记密码
          </button>
        ),
      });
    }
  } else {
    footerItems.push({
      key: 'back-login',
      node: (
        <button
          type="button"
          disabled={busy}
          onClick={() => switchMode('login')}
          className="auth-footer-link"
        >
          返回登录
        </button>
      ),
    });
  }
  footerItems.push({
    key: 'about',
    node: (
      <Link to="/about" className="auth-footer-link">
        了解 {siteName}
      </Link>
    ),
  });

  return (
    <div className="app-page auth-layout !py-6">
      <main className="auth-panel">
        <section aria-labelledby="auth-title">
          <div className="auth-heading">
            <BrandMark className="h-10 w-10 drop-shadow-sm" gradientId="login-brand-coral" />
            <h1 id="auth-title">{headingTitle}</h1>
            <p>{headingSubtitle}</p>
          </div>

          {mode === 'login' && emailCodeEnabled && (
            <div className="auth-tabs mb-5" role="group" aria-label="登录方式">
              <button
                type="button"
                aria-pressed={loginMethod === 'password'}
                disabled={busy}
                onClick={() => switchLoginMethod('password')}
                className={`auth-tab ${loginMethod === 'password' ? 'auth-tab--active' : ''}`}
              >
                账号密码登录
              </button>
              <button
                type="button"
                aria-pressed={loginMethod === 'code'}
                disabled={busy}
                onClick={() => switchLoginMethod('code')}
                className={`auth-tab ${loginMethod === 'code' ? 'auth-tab--active' : ''}`}
              >
                验证码登录
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" aria-describedby={error ? 'auth-error' : undefined}>
            {mode === 'register' && strictUnconfigured && (
              <p role="status" className="status-banner status-banner--warning !p-3.5 leading-6">
                当前服务要求邮箱验证，但尚未配置邮件发送（SMTP），暂无法注册，请联系管理员。
              </p>
            )}

            <Input
              id="email"
              name="email"
              label="邮箱"
              type="email"
              inputMode="email"
              value={email}
              onChange={e => handleEmailChange(e.target.value)}
              placeholder="you@bbtalk.space"
              autoComplete={mode === 'login' ? 'username' : 'email'}
              autoCapitalize="none"
              spellCheck={false}
              disabled={loading}
            />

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

            {mode !== 'register' && showCodeRow && (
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
                  onClick={() => void handleSendCode()}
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
                onChange={e => handlePasswordChange(e.target.value)}
                placeholder={mode === 'login' ? '请输入密码' : '至少 8 位，不能为纯数字'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                disabled={loading}
                suffix={
                  <PasswordVisibilityToggle
                    visible={showPassword}
                    disabled={loading}
                    onToggle={() => setShowPassword(value => !value)}
                  />
                }
              />
            )}

            {mode === 'register' && showCodeRow && (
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
                  onClick={() => void handleSendCode()}
                  className="min-h-12 shrink-0 whitespace-nowrap"
                >
                  {sendingCode ? '发送中...' : cooldown > 0 ? `${cooldown}s 后重试` : '重新发送'}
                </Button>
              </div>
            )}

            {mode === 'reset' && (
              <Input
                id="confirmPassword"
                name="confirmPassword"
                label="确认新密码"
                type={showConfirmPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                placeholder="请再次输入新密码"
                autoComplete="new-password"
                disabled={loading}
                suffix={
                  <PasswordVisibilityToggle
                    visible={showConfirmPassword}
                    disabled={loading}
                    labelShow="显示确认密码"
                    labelHide="隐藏确认密码"
                    onToggle={() => setShowConfirmPassword(value => !value)}
                  />
                }
              />
            )}

            {error && (
              <p id="auth-error" role="alert" className="status-banner status-banner--danger !p-3.5 leading-6">
                {error}
              </p>
            )}
            {success && (
              <p role="status" className="status-banner status-banner--success !p-3.5 leading-6">
                {success}
              </p>
            )}

            <div className="pt-1">
              <Button
                type="submit"
                size="large"
                loading={isRegisterStepOne ? sendingCode : loading}
                disabled={mode === 'register' && (strictUnconfigured || (isRegisterStepOne && cooldown > 0))}
                className="w-full"
              >
                {submitLabel}
              </Button>
            </div>

            <div className="auth-consent pt-0.5">
              <input
                id="auth-legal-consent"
                type="checkbox"
                checked={agreedLegal}
                onChange={e => updateLegalConsent(e.target.checked)}
                disabled={busy}
                aria-label="已阅读并同意服务条款与隐私政策"
                className="app-checkbox mt-0.5"
              />
              <span className="min-w-0">
                <label htmlFor="auth-legal-consent" className="cursor-pointer select-none">
                  已阅读并同意{' '}
                </label>
                <a
                  href="/terms/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="auth-consent-link whitespace-nowrap"
                >
                  服务条款
                </a>
                {' '}与{' '}
                <a
                  href="/privacy-policy/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="auth-consent-link whitespace-nowrap"
                >
                  隐私政策
                </a>
              </span>
            </div>
          </form>

          {mode === 'login' && demoLoginEnabled && (
            <div className="mt-5 border-t pt-4" style={{ borderColor: 'var(--color-line-subtle)' }}>
              <Button
                type="button"
                variant="secondary"
                size="large"
                loading={demoLoading}
                disabled={busy}
                onClick={() => void handleDemoLogin()}
                data-testid="demo-login-button"
                className="w-full"
              >
                {demoLoading ? '正在进入 Demo...' : '一键体验 Demo 账号'}
              </Button>
              <p className="mt-2 text-center text-xs leading-5" style={{ color: 'var(--color-muted)' }}>
                免注册即用 · 内置示例记录与防偷窥锁屏体验（数据定期重置）
              </p>
            </div>
          )}

          <div className="auth-footer">
            <div className="auth-footer-links">
              {footerItems.map((item, index) => (
                <Fragment key={item.key}>
                  {index > 0 && <span className="auth-footer-sep" aria-hidden="true">·</span>}
                  {item.node}
                </Fragment>
              ))}
            </div>

            {mode === 'login' && registrationEnabled === false && (
              <p className="mt-2 text-center text-xs leading-5" style={{ color: 'var(--color-muted)' }}>
                当前服务未开放注册，请联系管理员
              </p>
            )}

            {policyError && (
              <div role="status" className="mt-2 text-center text-xs leading-5" style={{ color: 'var(--color-muted)' }}>
                <p>无法读取注册设置，已有账户可继续登录。</p>
                <button
                  type="button"
                  className="mt-1 inline-flex min-h-9 items-center font-medium theme-primary-text hover:underline"
                  onClick={() => {
                    setPolicyError(false);
                    setPolicyAttempt(value => value + 1);
                  }}
                >
                  重试读取注册设置
                </button>
              </div>
            )}

            {registrationEnabled === null && !policyError && (
              <p role="status" className="mt-2 text-center text-xs" style={{ color: 'var(--color-faint)' }}>
                正在读取注册设置…
              </p>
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

      <Modal
        visible={consentModalOpen}
        title="服务条款与隐私政策"
        width="25rem"
        onClose={handleConsentCancel}
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <Button
              type="button"
              variant="secondary"
              onClick={handleConsentCancel}
              className="!bg-[var(--color-surface)] border border-[var(--color-line-strong)] hover:!bg-[var(--color-hover)]"
            >
              暂不同意
            </Button>
            <Button type="button" variant="primary" onClick={handleConsentContinue}>
              同意并继续
            </Button>
          </div>
        }
      >
        <p className="text-sm leading-6" style={{ color: 'var(--color-ink-secondary)' }}>
          继续前，请阅读并同意 {siteName} 的{' '}
          <a
            href="/terms/"
            target="_blank"
            rel="noopener noreferrer"
            className="auth-consent-link whitespace-nowrap font-medium"
          >
            《服务条款》
          </a>
          {' '}与{' '}
          <a
            href="/privacy-policy/"
            target="_blank"
            rel="noopener noreferrer"
            className="auth-consent-link whitespace-nowrap font-medium"
          >
            《隐私政策》
          </a>
          ，我们将仅在提供账号验证与个人记录同步所需范围内处理您的数据。
        </p>
      </Modal>
    </div>
  );
}
