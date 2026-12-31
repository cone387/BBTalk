import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BrandMark } from '../components/AppBrand'
import Icon from '../components/ui/Icon'
import { getPublicSetting, MIIT_BEIAN_URL } from '../config'
import { getAuthPolicy, getCurrentUser, isAuthenticated, loginAsDemo } from '../services/auth'
import { hydrateUserPreferences } from '../services/api/preferencesApi'
import { useTheme } from '../theme/ThemeContext'
import iosHome from '../assets/product/ios-home.png'
import webWorkspace from '../assets/product/workspace.png'
import desktopCompose from '../assets/product/desktop-compose.png'
import promoVideo from '../assets/product/promo-16x9.mp4'
import promoPoster from '../assets/product/promo-poster.jpg'
import './LandingPage.css'

const NAV_SECTIONS = [
  { id: 'demo', label: '演示' },
  { id: 'screens', label: '界面' },
  { id: 'features', label: '特色' },
  { id: 'privacy', label: '隐私' },
  { id: 'deploy', label: '自托管' },
  { id: 'download', label: '下载' },
  { id: 'faq', label: 'FAQ' },
] as const

type NavSectionId = (typeof NAV_SECTIONS)[number]['id']

export const LANDING_PAGE_TITLE = 'BBTalk · 你的私人碎碎念 — 防偷窥锁屏 · 开源自托管个人微博与多端笔记'

// Production product page. Kept entirely in frontend; no Expo runtime or CDN.
export default function LandingPage() {
  const navigate = useNavigate()
  const { isDark, setThemePreference } = useTheme()
  const siteIcp = getPublicSetting('VITE_SITE_ICP').trim()
  const externalDemoUrl = getPublicSetting('VITE_DEMO_URL').trim()
  const [demoLoginEnabled, setDemoLoginEnabled] = useState(false)
  const [demoLaunching, setDemoLaunching] = useState(false)
  const promoVideoRef = useRef<HTMLVideoElement>(null)
  const [promoStarted, setPromoStarted] = useState(false)
  const [activeSection, setActiveSection] = useState<NavSectionId | null>(() => {
    if (typeof window === 'undefined') return null
    const hash = window.location.hash.replace(/^#/, '')
    return NAV_SECTIONS.some(item => item.id === hash) ? (hash as NavSectionId) : null
  })
  const clickLockUntilRef = useRef(0)
  const clickUnlockTimerRef = useRef<number | null>(null)
  const syncActiveRef = useRef<() => void>(() => {})

  useEffect(() => {
    const previousTitle = document.title
    document.title = LANDING_PAGE_TITLE
    return () => { document.title = previousTitle }
  }, [])

  useEffect(() => {
    if (externalDemoUrl || typeof fetch !== 'function') return
    const controller = new AbortController()
    getAuthPolicy(controller.signal)
      .then(policy => {
        if (!controller.signal.aborted) {
          setDemoLoginEnabled(policy.demo_login_enabled === true)
        }
      })
      .catch(() => {})
    return () => controller.abort()
  }, [externalDemoUrl])

  const handleDemoStart = async () => {
    if (demoLaunching) return
    if (isAuthenticated() && !getCurrentUser()?.is_demo) {
      navigate('/demo')
      return
    }
    setDemoLaunching(true)
    try {
      const result = await loginAsDemo()
      if (result.success) {
        localStorage.removeItem('bbtalk_privacy_mode')
        localStorage.removeItem('bbtalk_privacy_timestamp')
        localStorage.setItem('bbtalk_last_activity', String(Date.now()))
        try { sessionStorage.setItem('bbtalk_privacy_unlocked_session', '1') } catch { /* ignore */ }
        void hydrateUserPreferences({ force: true, notify: false })
        window.location.href = '/'
        return
      }
      navigate('/demo')
    } catch {
      navigate('/demo')
    } finally {
      setDemoLaunching(false)
    }
  }

  const hasDemoEntry = Boolean(externalDemoUrl) || demoLoginEnabled

  useEffect(() => {
    let rafId = 0
    let scheduled = false

    const resolveActiveSection = (): NavSectionId | null => {
      const elements = NAV_SECTIONS
        .map(item => ({ id: item.id, el: document.getElementById(item.id) }))
        .filter((entry): entry is { id: NavSectionId; el: HTMLElement } => entry.el !== null)

      if (elements.length === 0) return null

      const viewportH = window.innerHeight || 800
      const probeY = Math.min(360, Math.max(180, Math.round(viewportH * 0.38)))
      const lastRect = elements[elements.length - 1].el.getBoundingClientRect()
      const firstRect = elements[0].el.getBoundingClientRect()
      const scrolledToBottom = firstRect.top < 0 && lastRect.bottom <= viewportH + 40

      if (scrolledToBottom) {
        return elements[elements.length - 1].id
      }

      let current: NavSectionId | null = null
      for (const { id, el } of elements) {
        if (el.getBoundingClientRect().top <= probeY) {
          current = id
        } else {
          break
        }
      }
      return current
    }

    const syncActiveSection = () => {
      scheduled = false
      rafId = 0
      if (Date.now() < clickLockUntilRef.current) return
      setActiveSection(resolveActiveSection())
    }
    syncActiveRef.current = syncActiveSection

    const onScrollOrResize = () => {
      if (scheduled) return
      scheduled = true
      if (typeof window.requestAnimationFrame === 'function') {
        rafId = window.requestAnimationFrame(syncActiveSection)
      } else {
        syncActiveSection()
      }
    }

    const onHashChange = () => {
      const hash = window.location.hash.replace(/^#/, '')
      if (NAV_SECTIONS.some(item => item.id === hash)) {
        setActiveSection(hash as NavSectionId)
      }
    }

    syncActiveSection()
    const viewportEl = document.querySelector<HTMLElement>('[data-testid="route-viewport"]')
    window.addEventListener('scroll', onScrollOrResize, { passive: true })
    document.addEventListener('scroll', onScrollOrResize, { passive: true, capture: true })
    viewportEl?.addEventListener('scroll', onScrollOrResize, { passive: true })
    window.addEventListener('resize', onScrollOrResize, { passive: true })
    window.addEventListener('hashchange', onHashChange)

    let observer: IntersectionObserver | null = null
    if (typeof IntersectionObserver === 'function') {
      observer = new IntersectionObserver(onScrollOrResize, {
        root: viewportEl ?? null,
        threshold: [0, 0.1, 0.25, 0.5],
      })
      for (const { id } of NAV_SECTIONS) {
        const el = document.getElementById(id)
        if (el) observer.observe(el)
      }
    }

    return () => {
      if (rafId && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(rafId)
      }
      if (clickUnlockTimerRef.current !== null) {
        window.clearTimeout(clickUnlockTimerRef.current)
        clickUnlockTimerRef.current = null
      }
      observer?.disconnect()
      window.removeEventListener('scroll', onScrollOrResize)
      document.removeEventListener('scroll', onScrollOrResize, true)
      viewportEl?.removeEventListener('scroll', onScrollOrResize)
      window.removeEventListener('resize', onScrollOrResize)
      window.removeEventListener('hashchange', onHashChange)
    }
  }, [])

  const handleNavClick = (id: NavSectionId) => {
    setActiveSection(id)
    clickLockUntilRef.current = Date.now() + 650
    if (clickUnlockTimerRef.current !== null) {
      window.clearTimeout(clickUnlockTimerRef.current)
    }
    clickUnlockTimerRef.current = window.setTimeout(() => {
      clickUnlockTimerRef.current = null
      clickLockUntilRef.current = 0
      syncActiveRef.current()
    }, 680)
  }

  const handlePlayPromo = () => {
    setPromoStarted(true)
    const video = promoVideoRef.current
    if (!video) return
    const playPromise = video.play()
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {})
    }
  }

  return <div className="landing-root">
<a href="#landing-main" className="landing-skip">跳到主要内容</a>

{/* Nav */}
<header className="glass sticky top-0 z-50 border-b border-black/5">
  <nav aria-label="产品导航" className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
    <Link to="/about" aria-label="BBTalk 产品介绍" className="flex items-center gap-2.5">
      <BrandMark className="w-9 h-9 shrink-0 drop-shadow-sm" gradientId="landing-nav-coral" />
      <span className="text-lg font-semibold tracking-tight">BBTalk</span>
    </Link>
    <div className="hidden md:flex items-center gap-1.5 text-sm">
      {NAV_SECTIONS.map(({ id, label }) => {
        const active = activeSection === id
        return (
          <a
            key={id}
            href={`#${id}`}
            aria-current={active ? 'location' : undefined}
            data-active={active ? 'true' : 'false'}
            onClick={() => handleNavClick(id)}
            className={`landing-nav-link${active ? ' is-active' : ''}`}
          >
            {label}
          </a>
        )
      })}
    </div>
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => setThemePreference(isDark ? 'light' : 'dark')}
        aria-label={isDark ? '切换到浅色模式' : '切换到深色模式'}
        title={isDark ? '切换到浅色模式' : '切换到深色模式'}
        className="app-icon-button rounded-full"
      >
        <Icon className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          {isDark
            ? <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v2m0 14v2m9-9h-2M5 12H3m15.364-6.364-1.414 1.414M7.05 16.95l-1.414 1.414m12.728 0-1.414-1.414M7.05 7.05 5.636 5.636M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
            : <path strokeLinecap="round" strokeLinejoin="round" d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" />}
        </Icon>
      </button>
      {hasDemoEntry && (
        externalDemoUrl ? (
          <a
            href={externalDemoUrl}
            data-testid="landing-nav-demo-cta"
            className="landing-cta-secondary hidden sm:inline-flex items-center gap-1.5 text-sm font-medium px-3.5 py-2 rounded-full transition"
          >
            在线体验
          </a>
        ) : (
          <button
            type="button"
            disabled={demoLaunching}
            onClick={() => void handleDemoStart()}
            data-testid="landing-nav-demo-cta"
            className="landing-cta-secondary hidden sm:inline-flex items-center gap-1.5 text-sm font-medium px-3.5 py-2 rounded-full transition disabled:opacity-60"
          >
            {demoLaunching ? '进入中…' : '在线体验'}
          </button>
        )
      )}
      <Link to="/app" className="landing-cta-primary text-sm font-medium px-4 py-2 rounded-full transition">
        进入 BBTalk
      </Link>
    </div>
  </nav>
</header>

<main id="landing-main">
{/* Hero */}
<section className="grid-bg relative overflow-hidden">
  <div className="max-w-6xl mx-auto px-6 pt-16 md:pt-24 pb-20 md:pb-28 grid md:grid-cols-2 gap-10 lg:gap-16 items-center">
    <div className="anim-fade-up">
      <span className="landing-badge inline-flex items-center gap-2 text-xs font-medium px-3 py-1.5 rounded-full">
        <span className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--lp-primary)' }}></span>
        防偷窥锁屏 · 官方四端 · 开源自托管
      </span>
      <h1 className="mt-6 text-[32px] sm:text-5xl md:text-[52px] lg:text-[60px] font-bold tracking-tight leading-[1.1]">
        <span className="block whitespace-nowrap">你的<span className="text-gradient">私人碎碎念</span></span>
        <span className="block">都值得被记住</span>
      </h1>
      <p className="mt-6 text-base md:text-lg leading-relaxed max-w-xl" style={{ color: 'var(--lp-muted)' }}>
        BBTalk 是一款主打<strong>防偷窥锁屏与锁定态速记</strong>的开源自托管个人微博应用 —— 灵感、读书、心情、代码片段，
        随手一记，留给之后的自己。离开自动模糊历史记录，不解锁也能直接记一笔；支持 Markdown、图音视频附件与官方四端同步。
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link to="/app" className="landing-cta-hero inline-flex items-center gap-2 px-5 py-3 rounded-2xl font-medium shadow-soft transition">
          立即开始
          <svg aria-hidden="true" focusable="false" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round"></path></svg>
        </Link>
        {externalDemoUrl ? (
          <a
            href={externalDemoUrl}
            data-testid="landing-demo-cta"
            className="landing-cta-secondary inline-flex items-center gap-2 px-5 py-3 rounded-2xl font-medium transition"
          >
            <svg aria-hidden="true" focusable="false" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
            一键体验 Demo
          </a>
        ) : demoLoginEnabled ? (
          <button
            type="button"
            disabled={demoLaunching}
            onClick={() => void handleDemoStart()}
            data-testid="landing-demo-cta"
            className="landing-cta-secondary inline-flex items-center gap-2 px-5 py-3 rounded-2xl font-medium transition disabled:opacity-60"
          >
            <svg aria-hidden="true" focusable="false" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
            {demoLaunching ? '正在进入 Demo...' : '一键体验 Demo'}
          </button>
        ) : null}
        <a href="#download" className="landing-cta-secondary inline-flex items-center gap-2 px-5 py-3 rounded-2xl font-medium transition">
          <svg aria-hidden="true" focusable="false" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
          下载客户端
        </a>
        <a href="https://github.com/cone387/BBTalk" target="_blank" rel="noopener noreferrer" className="landing-cta-secondary inline-flex items-center gap-2 px-5 py-3 rounded-2xl font-medium transition">
          <svg aria-hidden="true" focusable="false" className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor"><path d="M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.4.7-4.1-1.6-4.1-1.6-.5-1.4-1.4-1.8-1.4-1.8-1.1-.7.1-.7.1-.7 1.2.1 1.9 1.3 1.9 1.3 1.1 1.9 2.9 1.4 3.6 1 .1-.8.4-1.4.8-1.7-2.7-.3-5.6-1.4-5.6-6 0-1.3.5-2.4 1.3-3.3-.1-.4-.6-1.6.1-3.3 0 0 1-.3 3.3 1.3a11.5 11.5 0 0 1 6 0c2.3-1.6 3.3-1.3 3.3-1.3.7 1.7.2 2.9.1 3.3.8.9 1.3 2 1.3 3.3 0 4.6-2.9 5.6-5.6 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .3"></path></svg>
          GitHub 开源
        </a>
      </div>
      <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs" style={{ color: 'var(--lp-muted)' }}>
        <span className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> 防偷窥锁屏 + 锁定态速记</span>
        <span className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> 100% MIT 开源</span>
        <span className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> 无广告无追踪</span>
        <span className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> 一行 Docker 自托管</span>
      </div>
    </div>

    {/* 保留原有手机外框，内部展示当前 iOS 原生运行截图。 */}
    <div className="relative anim-fade-up" style={{"animationDelay": ".15s"}}>
      <div className="blob" style={{"width": "240px", "height": "240px", "background": "#BFDBFE", "top": "-30px", "right": "-20px"}}></div>
      <div className="blob" style={{"width": "240px", "height": "240px", "background": "#E9D5FF", "bottom": "-30px", "left": "-20px"}}></div>
      <div className="relative mx-auto w-[260px] sm:w-[280px] md:w-[320px] max-w-full aspect-[9/19] rounded-[3rem] p-3 shadow-soft anim-float" style={{"background": "#0B0B0E"}}>
        <div className="absolute top-2 left-1/2 -translate-x-1/2 w-24 h-6 rounded-b-2xl z-10 pointer-events-none" style={{"background": "#0B0B0E"}}></div>
        <a href={iosHome} target="_blank" rel="noopener noreferrer" aria-label="查看 iOS 界面大图" className="landing-media-frame block w-full h-full rounded-[2.5rem] overflow-hidden">
          <img src={iosHome} width="1178" height="2556" alt="BBTalk iOS 当前界面" className="w-full h-full object-contain" />
        </a>
      </div>
      <p className="mt-6 text-center text-xs" style={{ color: 'var(--lp-muted)' }}>iOS 1.3.17 · 实际界面，示例内容 · 点击查看大图</p>
    </div>
  </div>
</section>

{/* Trust strip */}
<section className="landing-section-alt border-y">
  <div className="max-w-6xl mx-auto px-6 py-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-xs" style={{ color: 'var(--lp-muted)' }}>
    <span>iOS</span><span>·</span>
    <span>Android</span><span>·</span>
    <span>Windows 桌面端</span><span>·</span>
    <span>Web 网页版</span><span>·</span>
    <span>防偷窥锁屏</span><span>·</span>
    <span>深浅多主题</span>
  </div>
</section>

{/* Product Promo Video (lazy-loaded via preload="none" + poster so first paint stays instant) */}
<section id="demo" className="pt-20 md:pt-28">
  <div className="max-w-5xl mx-auto px-6">
    <div className="text-center max-w-2xl mx-auto">
      <span className="landing-eyebrow text-xs font-semibold uppercase tracking-widest">PRODUCT FILM · 21S</span>
      <h2 className="mt-3 text-3xl md:text-4xl font-bold tracking-tight">21 秒看懂 BBTalk</h2>
      <p className="mt-4" style={{ color: 'var(--lp-muted)' }}>随手记录、真实防偷窥锁屏、锁定态快速记录，以及一行 Docker 命令开源自部署。</p>
    </div>
    <div className="mt-10 bg-white rounded-3xl p-3 sm:p-5 border border-black/5 shadow-soft">
      <div className="landing-media-frame relative aspect-video rounded-2xl overflow-hidden border">
        <video
          ref={promoVideoRef}
          src={promoVideo}
          poster={promoPoster}
          preload="none"
          playsInline
          controls={promoStarted}
          onPlay={() => setPromoStarted(true)}
          aria-label="BBTalk 21 秒产品宣传视频"
          className="w-full h-full object-cover block"
        />
        {!promoStarted && (
          <button
            type="button"
            onClick={handlePlayPromo}
            aria-label="播放 BBTalk 21 秒产品宣传视频"
            className="landing-demo-overlay group absolute inset-0 flex items-end justify-center pb-4 sm:pb-7 transition cursor-pointer"
          >
            <span className="landing-demo-pill inline-flex items-center gap-2.5 rounded-full pl-3 pr-5 py-2 text-xs sm:text-sm font-medium shadow-lg transition-transform group-hover:scale-[1.03]">
              <span className="flex h-8 w-8 items-center justify-center rounded-full" style={{ background: 'var(--lp-primary)', color: '#ffffff' }}>
                <svg aria-hidden="true" focusable="false" className="w-4 h-4 ml-0.5" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M8 5.14v14l11-7-11-7z" />
                </svg>
              </span>
              播放宣传片 · 00:21
            </span>
          </button>
        )}
      </div>
      <div className="mt-4 px-2 flex flex-wrap items-center justify-between gap-2 text-xs" style={{ color: 'var(--lp-muted)' }}>
        <span>1080p · 点击播放后加载，不影响首屏打开速度</span>
        {hasDemoEntry ? (
          externalDemoUrl ? (
            <a href={externalDemoUrl} className="landing-link inline-flex items-center gap-1 font-medium hover:underline">
              免注册直接上手体验 240 条预置示例与防偷窥锁屏 →
            </a>
          ) : (
            <button
              type="button"
              disabled={demoLaunching}
              onClick={() => void handleDemoStart()}
              className="landing-link inline-flex items-center gap-1 font-medium hover:underline disabled:opacity-60"
            >
              {demoLaunching ? '正在进入 Demo…' : '免注册直接上手体验 240 条预置示例与防偷窥锁屏 →'}
            </button>
          )
        ) : (
          <span>重点展示：防偷窥锁屏 · 锁定态速记 · Docker 自部署</span>
        )}
      </div>
    </div>
  </div>
</section>

{/* Current client screenshots, using the existing rounded-card visual style. */}
<section id="screens" className="pt-20 md:pt-28">
  <div className="max-w-6xl mx-auto px-6">
    <div className="text-center max-w-2xl mx-auto">
      <span className="landing-eyebrow text-xs font-semibold uppercase tracking-widest">ON YOUR DEVICES</span>
      <h2 className="mt-3 text-3xl md:text-4xl font-bold tracking-tight">在不同设备上，接着记录</h2>
      <p className="mt-4" style={{ color: 'var(--lp-muted)' }}>手机上记下日常，浏览器里整理回顾，工作时从桌面快速记一笔。</p>
    </div>
    <div className="mt-14 grid md:grid-cols-2 gap-5">
      <figure className="bg-white rounded-3xl p-6 border border-black/5 flex flex-col">
        <a href={webWorkspace} target="_blank" rel="noopener noreferrer" aria-label="查看 Web 界面大图" className="landing-media-frame flex items-center justify-center h-[240px] sm:h-[320px] rounded-2xl overflow-hidden border">
          <img src={webWorkspace} width="1360" height="980" loading="lazy" alt="BBTalk Web 当前界面" className="w-full h-full object-contain" />
        </a>
        <figcaption className="flex flex-1 flex-col">
          <h3 className="mt-5 text-lg font-semibold tracking-tight">Web · 完整的记录空间</h3>
          <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>在浏览器里编辑与发布，通过搜索、标签和置顶整理记录。草稿自动保存，附件上传失败可重试，存储与备份设置集中管理。</p>
          <p className="mt-3 text-xs" style={{ color: 'var(--lp-muted)' }}>正式 Web 实际界面 · 示例内容 · 点击图片查看大图</p>
          <div className="mt-auto pt-3">
            <Link to="/app" className="landing-link inline-flex items-center min-h-11 text-sm font-medium hover:underline">打开 Web 版 →</Link>
          </div>
        </figcaption>
      </figure>
      <figure className="bg-white rounded-3xl p-6 border border-black/5 flex flex-col">
        <a href={desktopCompose} target="_blank" rel="noopener noreferrer" aria-label="查看桌面端界面大图" className="landing-media-frame flex items-center justify-center h-[240px] sm:h-[320px] p-3 rounded-2xl overflow-hidden border">
          <img src={desktopCompose} width="880" height="398" loading="lazy" alt="BBTalk 桌面快捷记录当前界面" className="w-full h-full object-contain" />
        </a>
        <figcaption className="flex flex-1 flex-col">
          <h3 className="mt-5 text-lg font-semibold tracking-tight">桌面端 · 随手记一笔</h3>
          <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>通过系统托盘或全局快捷键唤起轻量窗口。支持截图、拖拽附件与标签，关闭前保留草稿；发布后可在同一服务器的 Web 和手机端查看。</p>
          <p className="mt-3 text-xs" style={{ color: 'var(--lp-muted)' }}>Windows 桌面端实际界面 · 示例内容 · 点击图片查看大图</p>
          <div className="mt-auto pt-3 flex flex-wrap items-center gap-4">
            <a href="https://apps.microsoft.com/detail/9P3PX3SNG1LF" target="_blank" rel="noopener noreferrer" className="landing-link inline-flex items-center min-h-11 text-sm font-medium hover:underline">从 Microsoft Store 获取 →</a>
            <a href="/downloads/desktop/BBTalk-Setup-latest.exe" download className="inline-flex items-center min-h-11 text-sm hover:underline" style={{ color: 'var(--lp-muted)' }}>直装包 (.exe)</a>
          </div>
        </figcaption>
      </figure>
    </div>
  </div>
</section>

{/* Features */}
<section id="features" className="py-20 md:py-28">
  <div className="max-w-6xl mx-auto px-6">
    <div className="text-center max-w-2xl mx-auto">
      <span className="landing-eyebrow text-xs font-semibold uppercase tracking-widest">CORE FEATURES</span>
      <h2 className="mt-3 text-3xl md:text-4xl font-bold tracking-tight">为「想随手记下一切」而生</h2>
      <p className="mt-4" style={{ color: 'var(--lp-muted)' }}>每一项功能都来自真实使用场景，不堆砌、不打扰。</p>
    </div>

    <div className="mt-14 grid md:grid-cols-2 lg:grid-cols-3 gap-5">

        <div className="group relative bg-white rounded-3xl p-6 border border-black/5 hover-lift">
          <div className="feature-icon-wrap landing-feature-icon w-12 h-12 rounded-2xl flex items-center justify-center" style={{ '--icon-color': '#3B82F6' } as React.CSSProperties}>
            <svg aria-hidden="true" focusable="false" className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>
          </div>
          <h3 className="mt-5 text-lg font-semibold tracking-tight">Markdown 原生支持</h3>
          <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>代码块、列表、引用、链接与加粗，让灵感和长一点的想法都写得清楚。</p>
        </div>

        <div className="group relative bg-white rounded-3xl p-6 border border-black/5 hover-lift">
          <div className="feature-icon-wrap landing-feature-icon w-12 h-12 rounded-2xl flex items-center justify-center" style={{ '--icon-color': '#A855F7' } as React.CSSProperties}>
            <svg aria-hidden="true" focusable="false" className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"></path></svg>
          </div>
          <h3 className="mt-5 text-lg font-semibold tracking-tight">附件 · 图音视频</h3>
          <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>每条记录都能附图片、视频、音频和文件；查看上传状态，失败的附件可以单独重试。</p>
        </div>

        <div className="group relative bg-white rounded-3xl p-6 border border-black/5 hover-lift">
          <div className="feature-icon-wrap landing-feature-icon w-12 h-12 rounded-2xl flex items-center justify-center" style={{ '--icon-color': '#EC4899' } as React.CSSProperties}>
            <svg aria-hidden="true" focusable="false" className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path><line x1="7" y1="7" x2="7.01" y2="7"></line></svg>
          </div>
          <h3 className="mt-5 text-lg font-semibold tracking-tight">智能标签系统</h3>
          <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>输入 #标签名 自动创建，支持自定义颜色与拖拽排序；结合关键词搜索和标签筛选找回记录。</p>
        </div>

        <div className="group relative bg-white rounded-3xl p-6 border border-black/5 hover-lift">
          <div className="feature-icon-wrap landing-feature-icon w-12 h-12 rounded-2xl flex items-center justify-center" style={{ '--icon-color': '#10B981' } as React.CSSProperties}>
            <svg aria-hidden="true" focusable="false" className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
          </div>
          <h3 className="mt-5 text-lg font-semibold tracking-tight">防偷窥锁屏 · 锁定态速记</h3>
          <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>离开超时自动模糊全屏历史记录，刷新页面仍保持防窥；无需解锁即可直接在锁定态输入发布，移动端支持 Face ID / 生物识别解锁。</p>
        </div>

        <div className="group relative bg-white rounded-3xl p-6 border border-black/5 hover-lift">
          <div className="feature-icon-wrap landing-feature-icon w-12 h-12 rounded-2xl flex items-center justify-center" style={{ '--icon-color': '#F59E0B' } as React.CSSProperties}>
            <svg aria-hidden="true" focusable="false" className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
          </div>
          <h3 className="mt-5 text-lg font-semibold tracking-tight">数据自由</h3>
          <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>导出 JSON，或包含附件的 ZIP；更换服务器前先备份并核对文件完整性。</p>
        </div>

        <div className="group relative bg-white rounded-3xl p-6 border border-black/5 hover-lift">
          <div className="feature-icon-wrap landing-feature-icon w-12 h-12 rounded-2xl flex items-center justify-center" style={{ '--icon-color': '#0EA5E9' } as React.CSSProperties}>
            <svg aria-hidden="true" focusable="false" className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>
          </div>
          <h3 className="mt-5 text-lg font-semibold tracking-tight">多端同步</h3>
          <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>各端使用同一服务器与账号访问已发布记录；未发布草稿保存在当前浏览器或设备。</p>
        </div>

        <div className="group relative bg-white rounded-3xl p-6 border border-black/5 hover-lift">
          <div className="feature-icon-wrap landing-feature-icon w-12 h-12 rounded-2xl flex items-center justify-center" style={{ '--icon-color': '#6366F1' } as React.CSSProperties}>
            <svg aria-hidden="true" focusable="false" className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path><path d="M19 10v2a7 7 0 0 1-14 0v-2"></path><line x1="12" y1="19" x2="12" y2="23"></line><line x1="8" y1="23" x2="16" y2="23"></line></svg>
          </div>
          <h3 className="mt-5 text-lg font-semibold tracking-tight">语音速记</h3>
          <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>原生客户端提供录音入口，转文字视设备与版本而定；Web 支持音频上传和播放，暂不提供内置录音。</p>
        </div>

        <div className="group relative bg-white rounded-3xl p-6 border border-black/5 hover-lift">
          <div className="feature-icon-wrap landing-feature-icon w-12 h-12 rounded-2xl flex items-center justify-center" style={{ '--icon-color': '#F43F5E' } as React.CSSProperties}>
            <svg aria-hidden="true" focusable="false" className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>
          </div>
          <h3 className="mt-5 text-lg font-semibold tracking-tight">位置标记</h3>
          <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>授权后可选附加位置信息，让每条碎碎念都有「时空坐标」。</p>
        </div>

        <div className="group relative bg-white rounded-3xl p-6 border border-black/5 hover-lift">
          <div className="feature-icon-wrap landing-feature-icon w-12 h-12 rounded-2xl flex items-center justify-center" style={{ '--icon-color': '#14B8A6' } as React.CSSProperties}>
            <svg aria-hidden="true" focusable="false" className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"></path></svg>
          </div>
          <h3 className="mt-5 text-lg font-semibold tracking-tight">本地或云存储</h3>
          <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>附件可存服务器本地，或对接 S3 兼容存储；支持存储迁移，迁移前请做好备份。</p>
        </div>

        <div className="group relative bg-white rounded-3xl p-6 border border-black/5 hover-lift">
          <div className="feature-icon-wrap landing-feature-icon w-12 h-12 rounded-2xl flex items-center justify-center" style={{ '--icon-color': '#3B82F6' } as React.CSSProperties}>
            <svg aria-hidden="true" focusable="false" className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path><polyline points="17 21 17 13 7 13 7 21"></polyline><polyline points="7 3 7 8 15 8"></polyline></svg>
          </div>
          <h3 className="mt-5 text-lg font-semibold tracking-tight">草稿与恢复</h3>
          <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>Web 自动保存未完成的文字与附件，在同一浏览器恢复后继续写；草稿不会自动跨端同步。</p>
        </div>

        <div className="group relative bg-white rounded-3xl p-6 border border-black/5 hover-lift">
          <div className="feature-icon-wrap landing-feature-icon w-12 h-12 rounded-2xl flex items-center justify-center" style={{ '--icon-color': '#8B5CF6' } as React.CSSProperties}>
            <svg aria-hidden="true" focusable="false" className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line></svg>
          </div>
          <h3 className="mt-5 text-lg font-semibold tracking-tight">记录管理</h3>
          <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>置顶常用记录，用评论补充后续；选择公开或仅自己可见，误删可撤销，多处修改有冲突提醒。</p>
        </div>

        <div className="group relative bg-white rounded-3xl p-6 border border-black/5 hover-lift">
          <div className="feature-icon-wrap landing-feature-icon w-12 h-12 rounded-2xl flex items-center justify-center" style={{ '--icon-color': '#06B6D4' } as React.CSSProperties}>
            <svg aria-hidden="true" focusable="false" className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line></svg>
          </div>
          <h3 className="mt-5 text-lg font-semibold tracking-tight">桌面快捷记录</h3>
          <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>通过系统托盘与全局快捷键唤起，支持截图与拖拽附件、保留草稿；Windows 安装版支持自动检查更新。</p>
        </div>

    </div>
  </div>
</section>

{/* Privacy */}
<section id="privacy" className="landing-surface py-20 md:py-28 relative overflow-hidden border-y">
  <div className="absolute inset-0 grid-bg opacity-60"></div>
  <div className="blob" style={{"width": "260px", "height": "260px", "background": "#A5B4FC", "top": "-40px", "left": "-40px", "opacity": ".35"}}></div>
  <div className="blob" style={{"width": "220px", "height": "220px", "background": "#FBCFE8", "top": "60px", "right": "-40px", "opacity": ".25"}}></div>
  <div className="max-w-6xl mx-auto px-6 grid md:grid-cols-2 gap-12 items-center relative">
    <div>
      <span className="landing-eyebrow text-xs font-semibold uppercase tracking-widest">PRIVACY LOCK · ANTI-PEEP</span>
      <h2 className="mt-3 text-3xl md:text-5xl font-bold leading-[1.1] tracking-tight" style={{ color: 'var(--lp-ink)' }}>
        工位防偷窥，<br />
        <span className="text-gradient">数据只属于你自己。</span>
      </h2>
      <p className="mt-6 leading-relaxed max-w-lg" style={{ color: 'var(--lp-muted)' }}>
        在办公室或咖啡馆写私人碎碎念，再也不用担心旁人一瞥。离开超时自动模糊屏幕历史内容，刷新依旧保持锁定，
        且锁定状态下依然可以直接盲打速记并发布；同时通过开源自托管与服务端权限校验，把数据完全留在自己手里。
      </p>
      <ul className="mt-8 space-y-3.5">

          <li className="flex items-start gap-3">
            <span className="mt-0.5 w-5 h-5 rounded-full flex items-center justify-center shrink-0" style={{"background": "rgba(16,185,129,0.14)"}}>
              <svg aria-hidden="true" focusable="false" className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="#10B981" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
            </span>
            <span style={{ color: 'var(--lp-ink-secondary)' }}>防偷窥锁屏：支持 1–60 分钟自定义超时模糊，刷新页面不露底</span>
          </li>

          <li className="flex items-start gap-3">
            <span className="mt-0.5 w-5 h-5 rounded-full flex items-center justify-center shrink-0" style={{"background": "rgba(16,185,129,0.14)"}}>
              <svg aria-hidden="true" focusable="false" className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="#10B981" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
            </span>
            <span style={{ color: 'var(--lp-ink-secondary)' }}>锁定态直接速记：无需解锁暴露过往记录，直接输入发布新碎碎念</span>
          </li>

          <li className="flex items-start gap-3">
            <span className="mt-0.5 w-5 h-5 rounded-full flex items-center justify-center shrink-0" style={{"background": "rgba(16,185,129,0.14)"}}>
              <svg aria-hidden="true" focusable="false" className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="#10B981" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
            </span>
            <span style={{ color: 'var(--lp-ink-secondary)' }}>原生 iOS / Android 支持 Face ID 与生物识别快速解锁</span>
          </li>

          <li className="flex items-start gap-3">
            <span className="mt-0.5 w-5 h-5 rounded-full flex items-center justify-center shrink-0" style={{"background": "rgba(16,185,129,0.14)"}}>
              <svg aria-hidden="true" focusable="false" className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="#10B981" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
            </span>
            <span style={{ color: 'var(--lp-ink-secondary)' }}>MIT 完全开源，支持本地存储与 S3 兼容存储在线迁移</span>
          </li>

          <li className="flex items-start gap-3">
            <span className="mt-0.5 w-5 h-5 rounded-full flex items-center justify-center shrink-0" style={{"background": "rgba(16,185,129,0.14)"}}>
              <svg aria-hidden="true" focusable="false" className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="#10B981" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
            </span>
            <span style={{ color: 'var(--lp-ink-secondary)' }}>支持导出记录与附件；自托管的服务器安全和备份由你管理</span>
          </li>

      </ul>
    </div>
    <div className="flex justify-center">
      <div className="relative">
        <div className="blob" style={{"width": "280px", "height": "280px", "background": "#A5B4FC", "top": "-20px", "left": "-20px", "opacity": ".4"}}></div>
        <div className="relative w-64 h-64 rounded-full flex items-center justify-center shadow-glow anim-float" style={{"background": "linear-gradient(135deg,#0A84FF,#BF5AF2)"}}>
          <svg aria-hidden="true" focusable="false" className="w-32 h-32" style={{"color": "rgba(255,255,255,0.95)"}} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
            <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
          </svg>
        </div>
      </div>
    </div>
  </div>
</section>

{/* Self-host */}
<section id="deploy" className="landing-section-alt py-20 md:py-28">
  <div className="max-w-6xl mx-auto px-6 grid md:grid-cols-2 gap-12 items-center">
    <div>
      <span className="landing-eyebrow text-xs font-semibold uppercase tracking-widest">SELF-HOSTED</span>
      <h2 className="mt-3 text-3xl md:text-4xl font-bold tracking-tight">一行命令，自己当老板</h2>
      <p className="mt-4 leading-relaxed" style={{ color: 'var(--lp-muted)' }}>
        完全开源 + Docker 单容器，无需复杂依赖。把 BBTalk 部署在兼容的 NAS、VPS 或自建服务器上，
        数据存储由你配置；服务器、域名和存储费用由你承担。
      </p>
      <div className="mt-6 flex flex-wrap gap-5">
        <Link to="/deploy" className="landing-link inline-flex items-center gap-2 font-medium hover:gap-3 transition-all">
          Docker 部署指南
          <svg aria-hidden="true" focusable="false" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>
        </Link>
        <Link to="/compare" className="inline-flex items-center gap-2 font-medium hover:gap-3 transition-all" style={{ color: 'var(--lp-muted)' }}>
          对比 Flomo / Memos
        </Link>
      </div>
    </div>
    <div className="min-w-0 overflow-x-auto rounded-2xl p-6 shadow-soft text-xs sm:text-sm font-mono leading-relaxed border border-white/10" style={{"background": "#0B0B0E"}}>
      <div className="flex items-center gap-1.5 mb-4">
        <div className="w-3 h-3 rounded-full bg-red-400"></div>
        <div className="w-3 h-3 rounded-full bg-yellow-400"></div>
        <div className="w-3 h-3 rounded-full bg-green-400"></div>
        <span className="ml-2 text-xs" style={{"color": "rgba(255,255,255,0.62)"}}>terminal</span>
      </div>
      <div style={{"color": "#34D399"}}>$ docker run -d \</div>
      <div className="ml-2" style={{"color": "rgba(255,255,255,0.88)"}}>--name bbtalk \</div>
      <div className="ml-2" style={{"color": "rgba(255,255,255,0.88)"}}>-p 4010:4010 \</div>
      <div className="ml-2" style={{"color": "rgba(255,255,255,0.88)"}}>-v bbtalk_data:/app/data \</div>
      <div className="ml-2" style={{"color": "rgba(255,255,255,0.88)"}}>ghcr.io/cone387/bbtalk:latest</div>
      <div className="mt-3" style={{"color": "rgba(255,255,255,0.62)"}}># 打开 http://localhost:4010</div>
      <div style={{"color": "rgba(255,255,255,0.62)"}}># 初始管理员密码请参阅部署文档</div>
    </div>
  </div>
</section>

{/* Download */}
<section id="download" className="py-20 md:py-28">
  <div className="max-w-4xl mx-auto px-6 text-center">
    <span className="landing-eyebrow text-xs font-semibold uppercase tracking-widest">GET STARTED</span>
    <h2 className="mt-3 text-3xl md:text-5xl font-bold tracking-tight">现在就开始记录</h2>
    <p className="mt-4" style={{ color: 'var(--lp-muted)' }}>先从 Web 开始 · 无需安装 · 支持自托管</p>
    <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5 max-w-4xl mx-auto">
      <Link to="/app" className="landing-cta-primary inline-flex items-center justify-center gap-2.5 px-4 py-4 rounded-2xl shadow-glow transition">
        <svg aria-hidden="true" focusable="false" className="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
        <div className="text-left">
          <div className="text-[10px] uppercase tracking-wider whitespace-nowrap" style={{"opacity": ".92"}}>立即使用</div>
          <div className="font-semibold text-sm whitespace-nowrap">Web 网页版</div>
        </div>
      </Link>
      <a href="https://apps.apple.com/app/id6762428762" target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center gap-2.5 text-white px-4 py-4 rounded-2xl border border-white/15 shadow-sm hover:opacity-90 transition" style={{"background": "#1C1C1E"}}>
        <svg aria-hidden="true" focusable="false" className="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="currentColor"><path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z"/></svg>
        <div className="text-left">
          <div className="text-[10px] uppercase tracking-wider whitespace-nowrap" style={{"opacity": ".92"}}>App Store</div>
          <div className="font-semibold text-sm whitespace-nowrap">iOS 客户端</div>
        </div>
      </a>
      <a href="https://apps.microsoft.com/detail/9P3PX3SNG1LF" target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center gap-2.5 text-white px-4 py-4 rounded-2xl shadow-sm hover:opacity-90 transition" style={{"background": "#0067B8"}}>
        <svg aria-hidden="true" focusable="false" className="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="currentColor"><path d="M2 3.5h9.5V13H2V3.5zm10.5 0H22V13h-9.5V3.5zM2 14h9.5v9.5H2V14zm10.5 0H22v9.5h-9.5V14z"/></svg>
        <div className="text-left">
          <div className="text-[10px] uppercase tracking-wider whitespace-nowrap" style={{"opacity": ".92"}}>Microsoft Store</div>
          <div className="font-semibold text-sm whitespace-nowrap">Windows 桌面端</div>
        </div>
      </a>
      <a href="/downloads/android/BBTalk-latest.apk" download className="inline-flex items-center justify-center gap-2.5 text-white px-4 py-4 rounded-2xl shadow-sm hover:opacity-90 transition" style={{"background": "#047857"}}>
        <svg aria-hidden="true" focusable="false" className="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="2" width="14" height="20" rx="2" ry="2"></rect><line x1="12" y1="18" x2="12.01" y2="18"></line></svg>
        <div className="text-left">
          <div className="text-[10px] uppercase tracking-wider whitespace-nowrap" style={{"opacity": ".92"}}>直接下载 · APK</div>
          <div className="font-semibold text-sm whitespace-nowrap">Android 客户端</div>
        </div>
      </a>
    </div>
    <div className="mt-8 space-y-3 text-sm leading-relaxed max-w-4xl mx-auto" style={{ color: 'var(--lp-muted)' }}>
      <p>iOS：<a href="https://apps.apple.com/app/id6762428762" target="_blank" rel="noopener noreferrer" className="landing-link underline">App Store 官方商店（推荐）</a>（支持大陆、港澳台、日、新、马区，含小组件与分享扩展）</p>
      <p>Windows：<a href="https://apps.microsoft.com/detail/9P3PX3SNG1LF" target="_blank" rel="noopener noreferrer" className="landing-link underline">Microsoft Store 官方商店（推荐）</a> · <a href="/downloads/desktop/BBTalk-Setup-latest.exe" download className="landing-link underline">下载 Windows 安装包</a>（<a href="https://github.com/cone387/BBTalk/releases/tag/desktop-stable" target="_blank" rel="noopener noreferrer" className="landing-link underline">GitHub Releases</a>），macOS 可先用 Web。</p>
      <p>Android：<a href="/downloads/android/BBTalk-latest.apk" download className="landing-link underline">下载 Android 安装包（APK）</a>（备用镜像：<a href="https://github.com/cone387/BBTalk/releases/tag/android-stable" target="_blank" rel="noopener noreferrer" className="landing-link underline">GitHub Releases</a>）</p>
      <p>原生端支持日历回顾、日期筛选和离线保存待提交记录，联网后可重试同步。</p>
    </div>
  </div>
</section>

{/* FAQ */}
<section id="faq" className="landing-section-alt py-20 md:py-28">
  <div className="max-w-3xl mx-auto px-6">
    <div className="text-center">
      <span className="landing-eyebrow text-xs font-semibold uppercase tracking-widest">FAQ</span>
      <h2 className="mt-3 text-3xl md:text-4xl font-bold tracking-tight">常见问题</h2>
    </div>
    <div className="mt-12 space-y-3">

        <details className="group bg-white rounded-2xl p-5 border border-black/5 hover:border-black/10 transition">
          <summary className="cursor-pointer flex items-center justify-between font-medium">
            <span>BBTalk 收费吗？</span>
            <svg aria-hidden="true" focusable="false" className="w-5 h-5 transition-transform group-open:rotate-180" style={{ color: 'var(--lp-muted)' }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="6 9 12 15 18 9"></polyline></svg>
          </summary>
          <p className="mt-3 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>BBTalk 源码开放，可自行部署使用。自托管的服务器、域名与存储费用由你承担；在线服务的开放注册与使用政策以对应站点说明为准。</p>
        </details>

        <details className="group bg-white rounded-2xl p-5 border border-black/5 hover:border-black/10 transition">
          <summary className="cursor-pointer flex items-center justify-between font-medium">
            <span>我的数据存在哪里？</span>
            <svg aria-hidden="true" focusable="false" className="w-5 h-5 transition-transform group-open:rotate-180" style={{ color: 'var(--lp-muted)' }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="6 9 12 15 18 9"></polyline></svg>
          </summary>
          <p className="mt-3 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>已发布内容保存在所连接的服务器，附件可使用服务器本地存储或 S3 兼容存储。可导出 JSON，或选择包含附件的 ZIP；迁移前请备份并核对文件是否完整。</p>
        </details>

        <details className="group bg-white rounded-2xl p-5 border border-black/5 hover:border-black/10 transition">
          <summary className="cursor-pointer flex items-center justify-between font-medium">
            <span>支持哪些设备？</span>
            <svg aria-hidden="true" focusable="false" className="w-5 h-5 transition-transform group-open:rotate-180" style={{ color: 'var(--lp-muted)' }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="6 9 12 15 18 9"></polyline></svg>
          </summary>
          <p className="mt-3 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>正式 Web 支持现代桌面和手机浏览器，无需安装。Windows 有桌面客户端，iOS 与 Android 有原生项目；当前获取方式见上方下载入口。macOS 用户可以先使用 Web。</p>
        </details>

        <details className="group bg-white rounded-2xl p-5 border border-black/5 hover:border-black/10 transition">
          <summary className="cursor-pointer flex items-center justify-between font-medium">
            <span>万一以后不维护了，我的数据怎么办？</span>
            <svg aria-hidden="true" focusable="false" className="w-5 h-5 transition-transform group-open:rotate-180" style={{ color: 'var(--lp-muted)' }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="6 9 12 15 18 9"></polyline></svg>
          </summary>
          <p className="mt-3 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>可导出 JSON 或包含附件的 ZIP，在自己的设备保存副本。即使项目停止维护，已导出的文件仍可读取；请定期备份并检查附件是否完整。</p>
        </details>

        <details className="group bg-white rounded-2xl p-5 border border-black/5 hover:border-black/10 transition">
          <summary className="cursor-pointer flex items-center justify-between font-medium">
            <span>会同步到其他平台吗？</span>
            <svg aria-hidden="true" focusable="false" className="w-5 h-5 transition-transform group-open:rotate-180" style={{ color: 'var(--lp-muted)' }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="6 9 12 15 18 9"></polyline></svg>
          </summary>
          <p className="mt-3 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>已发布的记录保存在你连接的服务器上。不同客户端使用同一服务器和账号，即可访问自己的记录。未发布草稿保存在当前浏览器或设备，不会自动变成跨端草稿。</p>
        </details>

        <details className="group bg-white rounded-2xl p-5 border border-black/5 hover:border-black/10 transition">
          <summary className="cursor-pointer flex items-center justify-between font-medium">
            <span>Web 可以直接录音吗？</span>
            <svg aria-hidden="true" focusable="false" className="w-5 h-5 transition-transform group-open:rotate-180" style={{ color: 'var(--lp-muted)' }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="6 9 12 15 18 9"></polyline></svg>
          </summary>
          <p className="mt-3 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>Web 支持上传和播放音频附件，暂不提供内置录音。原生客户端提供录音入口；语音转文字取决于设备、系统权限和安装版本。</p>
        </details>

        <details className="group bg-white rounded-2xl p-5 border border-black/5 hover:border-black/10 transition">
          <summary className="cursor-pointer flex items-center justify-between font-medium">
            <span>断网时还能记录吗？</span>
            <svg aria-hidden="true" focusable="false" className="w-5 h-5 transition-transform group-open:rotate-180" style={{ color: 'var(--lp-muted)' }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="6 9 12 15 18 9"></polyline></svg>
          </summary>
          <p className="mt-3 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>Web 可以保留本地草稿，发布与读取服务器记录需要联网。桌面端也可保留草稿；原生客户端支持离线保存待提交记录，恢复网络后重试同步，只有明确保存的记录才进入提交队列。</p>
        </details>

        <details className="group bg-white rounded-2xl p-5 border border-black/5 hover:border-black/10 transition">
          <summary className="cursor-pointer flex items-center justify-between font-medium">
            <span>防窥锁屏和私密记录有什么区别？</span>
            <svg aria-hidden="true" focusable="false" className="w-5 h-5 transition-transform group-open:rotate-180" style={{ color: 'var(--lp-muted)' }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="6 9 12 15 18 9"></polyline></svg>
          </summary>
          <p className="mt-3 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>防窥模式用于遮住当前屏幕上的内容；记录的公开或私密设置决定其他人是否能访问。私密记录和附件还受服务端权限校验保护，自托管时服务器安全与备份由你管理。</p>
        </details>

        <details className="group bg-white rounded-2xl p-5 border border-black/5 hover:border-black/10 transition">
          <summary className="cursor-pointer flex items-center justify-between font-medium">
            <span>进入后没有注册按钮怎么办？</span>
            <svg aria-hidden="true" focusable="false" className="w-5 h-5 transition-transform group-open:rotate-180" style={{ color: 'var(--lp-muted)' }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="6 9 12 15 18 9"></polyline></svg>
          </summary>
          <p className="mt-3 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>是否开放注册由当前服务器管理员设置。已有账号可以登录；没有账号时，请联系该站点管理员，或按部署文档建立自己的服务。</p>
        </details>

    </div>
  </div>
</section>

</main>
{/* Footer */}
<footer className="py-12 border-t" style={{ borderColor: 'var(--lp-border)' }}>
  <div className="max-w-6xl mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-4">
    <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
      <BrandMark className="w-7 h-7 shrink-0" gradientId="landing-footer-coral" />
      <span className="text-sm font-medium landing-ink">BBTalk</span>
      <span className="text-xs" style={{ color: 'var(--lp-faint)' }}>
        · © 2024-2026 cone387
        <span data-bbtalk-icp="true">
          {siteIcp && (
            <>
              {' · '}
              <a
                href={MIIT_BEIAN_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="landing-footer-link"
              >
                {siteIcp}
              </a>
            </>
          )}
        </span>
      </span>
    </div>
    <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs">
      <Link to="/deploy" className="landing-footer-link">自托管指南</Link>
      <Link to="/compare" className="landing-footer-link">产品对比</Link>
      <Link to="/en" className="landing-footer-link">English</Link>
      <a href="https://github.com/cone387/BBTalk" target="_blank" rel="noopener noreferrer" className="landing-footer-link">GitHub</a>
      <a href="/privacy-policy/" className="landing-footer-link">隐私政策</a>
      <a href="/support/" className="landing-footer-link">支持与反馈</a>
      <Link to="/app" className="landing-footer-link">进入应用</Link>
    </div>
  </div>
</footer>

  </div>
}
