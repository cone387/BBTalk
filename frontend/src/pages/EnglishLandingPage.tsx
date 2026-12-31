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
import './LandingPage.css'

const EN_NAV_SECTIONS = [
  { id: 'privacy-lock', label: 'Privacy Lock' },
  { id: 'clients', label: 'Official Apps' },
  { id: 'self-host', label: 'Docker Deploy' },
] as const

type EnNavSectionId = (typeof EN_NAV_SECTIONS)[number]['id']

export const ENGLISH_PAGE_TITLE = 'BBTalk — Self-Hosted Private Microblog & Notes with Privacy Blur Lock'

export default function EnglishLandingPage() {
  const navigate = useNavigate()
  const { isDark, setThemePreference } = useTheme()
  const siteIcp = getPublicSetting('VITE_SITE_ICP').trim()
  const externalDemoUrl = getPublicSetting('VITE_DEMO_URL').trim()
  const [demoLoginEnabled, setDemoLoginEnabled] = useState(false)
  const [demoLaunching, setDemoLaunching] = useState(false)
  const [activeSection, setActiveSection] = useState<EnNavSectionId | null>(() => {
    if (typeof window === 'undefined') return null
    const hash = window.location.hash.replace(/^#/, '')
    return EN_NAV_SECTIONS.some(item => item.id === hash) ? (hash as EnNavSectionId) : null
  })
  const clickLockUntilRef = useRef(0)
  const clickUnlockTimerRef = useRef<number | null>(null)
  const syncActiveRef = useRef<() => void>(() => {})

  useEffect(() => {
    const previousTitle = document.title
    const previousLang = document.documentElement.lang
    document.title = ENGLISH_PAGE_TITLE
    document.documentElement.lang = 'en'
    return () => {
      document.title = previousTitle
      document.documentElement.lang = previousLang || 'zh-CN'
    }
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

  useEffect(() => {
    let rafId = 0
    let scheduled = false
    const resolve = (): EnNavSectionId | null => {
      const elements = EN_NAV_SECTIONS
        .map(item => ({ id: item.id, el: document.getElementById(item.id) }))
        .filter((entry): entry is { id: EnNavSectionId; el: HTMLElement } => entry.el !== null)
      if (elements.length === 0) return null
      const viewportH = window.innerHeight || 800
      const probeY = Math.min(360, Math.max(180, Math.round(viewportH * 0.38)))
      const lastRect = elements[elements.length - 1].el.getBoundingClientRect()
      const firstRect = elements[0].el.getBoundingClientRect()
      if (firstRect.top < 0 && lastRect.bottom <= viewportH + 40) return elements[elements.length - 1].id
      let current: EnNavSectionId | null = null
      for (const { id, el } of elements) {
        if (el.getBoundingClientRect().top <= probeY) current = id
        else break
      }
      return current
    }
    const sync = () => {
      scheduled = false
      rafId = 0
      if (Date.now() < clickLockUntilRef.current) return
      setActiveSection(resolve())
    }
    syncActiveRef.current = sync
    const onScroll = () => {
      if (scheduled) return
      scheduled = true
      if (typeof window.requestAnimationFrame === 'function') rafId = window.requestAnimationFrame(sync)
      else sync()
    }
    sync()
    const viewportEl = document.querySelector<HTMLElement>('[data-testid="route-viewport"]')
    window.addEventListener('scroll', onScroll, { passive: true })
    document.addEventListener('scroll', onScroll, { passive: true, capture: true })
    viewportEl?.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })
    let observer: IntersectionObserver | null = null
    if (typeof IntersectionObserver === 'function') {
      observer = new IntersectionObserver(onScroll, {
        root: viewportEl ?? null,
        threshold: [0, 0.1, 0.25, 0.5],
      })
      for (const { id } of EN_NAV_SECTIONS) {
        const el = document.getElementById(id)
        if (el) observer.observe(el)
      }
    }
    return () => {
      if (rafId && typeof window.cancelAnimationFrame === 'function') window.cancelAnimationFrame(rafId)
      if (clickUnlockTimerRef.current !== null) {
        window.clearTimeout(clickUnlockTimerRef.current)
        clickUnlockTimerRef.current = null
      }
      observer?.disconnect()
      window.removeEventListener('scroll', onScroll)
      document.removeEventListener('scroll', onScroll, true)
      viewportEl?.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [])

  const handleNavClick = (id: EnNavSectionId) => {
    setActiveSection(id)
    clickLockUntilRef.current = Date.now() + 650
    if (clickUnlockTimerRef.current !== null) window.clearTimeout(clickUnlockTimerRef.current)
    clickUnlockTimerRef.current = window.setTimeout(() => {
      clickUnlockTimerRef.current = null
      clickLockUntilRef.current = 0
      syncActiveRef.current()
    }, 680)
  }

  return (
    <div className="landing-root">
      <a href="#en-main" className="landing-skip">Skip to main content</a>

      <header className="glass sticky top-0 z-50 border-b border-black/5">
        <nav aria-label="English navigation" className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link to="/en" aria-label="BBTalk English Home" className="flex items-center gap-2.5">
            <BrandMark className="w-9 h-9 shrink-0 drop-shadow-sm" gradientId="en-nav-coral" />
            <span className="text-lg font-semibold tracking-tight">BBTalk</span>
          </Link>
          <div className="hidden md:flex items-center gap-1.5 text-sm">
            {EN_NAV_SECTIONS.map(({ id, label }) => {
              const active = activeSection === id
              return (
                <a
                  key={id}
                  href={`#${id}`}
                  aria-current={active ? 'location' : undefined}
                  onClick={() => handleNavClick(id)}
                  className={`landing-nav-link${active ? ' is-active' : ''}`}
                >
                  {label}
                </a>
              )
            })}
            <Link to="/" className="landing-nav-link">简体中文</Link>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setThemePreference(isDark ? 'light' : 'dark')}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="app-icon-button rounded-full"
            >
              <Icon className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                {isDark
                  ? <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v2m0 14v2m9-9h-2M5 12H3m15.364-6.364-1.414 1.414M7.05 16.95l-1.414 1.414m12.728 0-1.414-1.414M7.05 7.05 5.636 5.636M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
                  : <path strokeLinecap="round" strokeLinejoin="round" d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" />}
              </Icon>
            </button>
            <Link to="/app" className="landing-cta-primary text-sm font-medium px-4 py-2 rounded-full transition">
              Open App
            </Link>
          </div>
        </nav>
      </header>

      <main id="en-main">
        <section className="grid-bg py-16 md:py-24">
          <div className="max-w-6xl mx-auto px-6 grid md:grid-cols-2 gap-12 items-center">
            <div>
              <span className="landing-badge inline-flex items-center gap-2 text-xs font-medium px-3 py-1.5 rounded-full">
                MIT Open Source · Privacy Blur Lock · Official 4-Platform Apps
              </span>
              <h1 className="mt-6 text-4xl sm:text-5xl font-bold tracking-tight leading-[1.12]">
                Your Private Microblog,<br />
                <span className="text-gradient">Shielded From Shoulder Surfing</span>
              </h1>
              <p className="mt-6 text-base md:text-lg leading-relaxed" style={{ color: 'var(--lp-muted)' }}>
                BBTalk is an open-source, self-hosted personal microblog and fleeting-notes app.
                Featuring an automatic <strong>Privacy Blur Lock with Locked Quick-Compose</strong>,
                one-line Docker deployment, and official Web, iOS, Windows, and Android clients.
              </p>
              <div className="mt-8 flex flex-wrap gap-2.5">
                {externalDemoUrl ? (
                  <a href={externalDemoUrl} data-testid="en-demo-cta" className="landing-cta-primary inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-medium whitespace-nowrap shadow-glow transition">
                    Try Live Demo
                  </a>
                ) : demoLoginEnabled ? (
                  <button
                    type="button"
                    disabled={demoLaunching}
                    onClick={() => void handleDemoStart()}
                    data-testid="en-demo-cta"
                    className="landing-cta-primary inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-medium whitespace-nowrap shadow-glow transition disabled:opacity-60"
                  >
                    {demoLaunching ? 'Launching Demo...' : 'Try Live Demo'}
                  </button>
                ) : null}
                <a href="#self-host" className={`${externalDemoUrl || demoLoginEnabled ? 'landing-cta-secondary' : 'landing-cta-primary shadow-glow'} inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-medium whitespace-nowrap transition`}>
                  Self-Host with Docker
                </a>
                <a href="https://github.com/cone387/BBTalk" target="_blank" rel="noopener noreferrer" className="landing-cta-secondary inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-medium whitespace-nowrap transition">
                  GitHub
                </a>
                <a href="https://apps.apple.com/app/id6762428762" target="_blank" rel="noopener noreferrer" className="landing-cta-secondary inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-medium whitespace-nowrap transition">
                  iOS App Store
                </a>
              </div>
              <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-xs" style={{ color: 'var(--lp-muted)' }}>
                <span>• 100% MIT Open Source</span>
                <span>• No Ads or Trackers</span>
                <span>• Local ↔ S3 Storage Migration</span>
                <span>• Full JSON &amp; ZIP Backups</span>
              </div>
            </div>

            <div className="flex justify-center">
              <div className="relative mx-auto w-[260px] sm:w-[290px] aspect-[9/19] rounded-[3rem] p-3 shadow-soft" style={{ background: '#0B0B0E' }}>
                <div className="landing-media-frame w-full h-full rounded-[2.5rem] overflow-hidden">
                  <img src={iosHome} width="1178" height="2556" alt="BBTalk native iOS app screenshot" className="w-full h-full object-contain" />
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="privacy-lock" className="landing-section-alt py-20 border-y" style={{ borderColor: 'var(--lp-border)' }}>
          <div className="max-w-5xl mx-auto px-6">
            <div className="max-w-2xl">
              <span className="landing-eyebrow text-xs font-semibold uppercase tracking-widest">SIGNATURE FEATURE</span>
              <h2 className="mt-3 text-3xl md:text-4xl font-bold tracking-tight">Privacy Blur Lock + Locked Quick-Compose</h2>
              <p className="mt-4 leading-relaxed" style={{ color: 'var(--lp-muted)' }}>
                Built for open offices, cafes, and shared spaces. After configurable inactivity (1–60 minutes, default 5 minutes),
                BBTalk automatically blurs every note on screen and preserves the locked state even if the page is refreshed.
              </p>
            </div>
            <div className="mt-10 grid md:grid-cols-3 gap-5">
              <div className="bg-white rounded-3xl p-6 border border-black/5">
                <h3 className="font-semibold text-lg">Zero-Leak Auto Blur</h3>
                <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>
                  Step away from your desk and your timeline blurs automatically—refreshing the browser never flashes private entries.
                </p>
              </div>
              <div className="bg-white rounded-3xl p-6 border border-black/5">
                <h3 className="font-semibold text-lg">Post Without Unlocking</h3>
                <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>
                  Capture new thoughts directly from the locked composer without uncovering your past notes in public.
                </p>
              </div>
              <div className="bg-white rounded-3xl p-6 border border-black/5">
                <h3 className="font-semibold text-lg">Biometric Native Unlock</h3>
                <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>
                  Native iOS and Android clients support Face ID and biometric unlock, alongside server-side private record permissions.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section id="clients" className="py-20">
          <div className="max-w-6xl mx-auto px-6">
            <div className="text-center max-w-2xl mx-auto">
              <span className="landing-eyebrow text-xs font-semibold uppercase tracking-widest">OFFICIAL CLIENTS</span>
              <h2 className="mt-3 text-3xl md:text-4xl font-bold tracking-tight">One Self-Hosted Server, Four Official Clients</h2>
              <p className="mt-4 text-sm md:text-base" style={{ color: 'var(--lp-muted)' }}>
                No hunting for fragmented third-party apps—connect every device to your own BBTalk instance.
              </p>
            </div>
            <div className="mt-12 grid md:grid-cols-2 gap-6">
              <div className="bg-white rounded-3xl p-6 border border-black/5">
                <img src={webWorkspace} width="1360" height="980" loading="lazy" alt="BBTalk Web Workspace" className="landing-media-frame w-full h-56 object-contain rounded-2xl border" />
                <h3 className="mt-5 text-lg font-semibold">Web App (Desktop-First)</h3>
                <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>
                  Markdown, image/video/audio/file attachments with per-file retry, <code>#tag</code> sorting, calendar heatmap, local browser drafts, and Runtime Status checks.
                </p>
              </div>
              <div className="bg-white rounded-3xl p-6 border border-black/5">
                <img src={desktopCompose} width="880" height="398" loading="lazy" alt="BBTalk Windows Desktop Quick Compose" className="landing-media-frame w-full h-56 object-contain rounded-2xl border p-3" />
                <h3 className="mt-5 text-lg font-semibold">Windows Desktop · iOS · Android</h3>
                <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>
                  <a href="https://apps.microsoft.com/detail/9P3PX3SNG1LF" target="_blank" rel="noopener noreferrer" className="landing-link underline">Windows (Microsoft Store)</a> with global hotkey quick-capture;{' '}
                  <a href="https://apps.apple.com/app/id6762428762" target="_blank" rel="noopener noreferrer" className="landing-link underline">iOS (App Store)</a> with widgets, Share Extension, Face ID &amp; audio recording;{' '}
                  <a href="https://github.com/cone387/BBTalk/releases/tag/android-stable" target="_blank" rel="noopener noreferrer" className="landing-link underline">Android APK</a> with offline cache &amp; outbox queue. macOS users can use the Web app for now.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section id="self-host" className="landing-section-alt py-20 border-t" style={{ borderColor: 'var(--lp-border)' }}>
          <div className="max-w-5xl mx-auto px-6 grid md:grid-cols-2 gap-10 items-center">
            <div>
              <span className="landing-eyebrow text-xs font-semibold uppercase tracking-widest">SELF-HOSTED</span>
              <h2 className="mt-3 text-3xl font-bold tracking-tight">One Command. Complete Data Ownership.</h2>
              <p className="mt-4 text-sm md:text-base leading-relaxed" style={{ color: 'var(--lp-muted)' }}>
                Single Docker container with SQLite by default (or PostgreSQL / MySQL), built-in Local ↔ S3 storage migration,
                full JSON/ZIP export &amp; restore, and self-registration disabled by default for private security.
              </p>
              <div className="mt-6 flex flex-wrap gap-4 text-sm">
                <Link to="/deploy" className="landing-link font-medium hover:underline">Full Deploy Guide (中文) →</Link>
                <a href="https://github.com/cone387/BBTalk/blob/master/docs/README.en.md" target="_blank" rel="noopener noreferrer" className="landing-link font-medium hover:underline">English Docs on GitHub →</a>
              </div>
            </div>
            <pre className="overflow-x-auto rounded-2xl p-6 text-xs sm:text-sm font-mono leading-relaxed text-emerald-300 shadow-soft border border-white/10" style={{ background: '#0B0B0E' }}>
{`docker run -d \\
  --name bbtalk \\
  -p 4010:4010 \\
  -v bbtalk_data:/app/data \\
  ghcr.io/cone387/bbtalk:latest

# Retrieve initial admin credentials:
docker exec bbtalk cat /app/data/credentials/initial-admin.json`}
            </pre>
          </div>
        </section>
      </main>

      <footer className="py-12 border-t" style={{ borderColor: 'var(--lp-border)' }}>
        <div className="max-w-6xl mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
            <BrandMark className="w-7 h-7 shrink-0" gradientId="en-footer-coral" />
            <span className="text-sm font-medium landing-ink">BBTalk</span>
            <span className="text-xs" style={{ color: 'var(--lp-faint)' }}>
              · © 2024-2026 cone387
              {siteIcp && (
                <>
                  {' · '}
                  <a href={MIIT_BEIAN_URL} target="_blank" rel="noopener noreferrer" className="landing-footer-link">
                    {siteIcp}
                  </a>
                </>
              )}
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-6 text-xs">
            <Link to="/" className="landing-footer-link">简体中文</Link>
            <Link to="/deploy" className="landing-footer-link">Deploy Guide</Link>
            <Link to="/compare" className="landing-footer-link">Compare</Link>
            <a href="https://github.com/cone387/BBTalk" target="_blank" rel="noopener noreferrer" className="landing-footer-link">GitHub</a>
            <a href="/privacy-policy/" className="landing-footer-link">Privacy</a>
            <a href="/support/" className="landing-footer-link">Support</a>
          </div>
        </div>
      </footer>
    </div>
  )
}
