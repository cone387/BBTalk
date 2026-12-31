import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import LandingPage from '../src/pages/LandingPage'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('distinguishes available clients and explains voice, offline and hosting limits', () => {
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><LandingPage /></MemoryRouter>)
  for (const name of ['BBTalk iOS 当前界面', 'BBTalk Web 当前界面', 'BBTalk 桌面快捷记录当前界面']) {
    expect(screen.getByRole('img', { name }).getAttribute('src')).toBeTruthy()
  }
  expect(screen.getByRole('heading', { name: 'Web · 完整的记录空间' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: '桌面端 · 随手记一笔' })).toBeTruthy()
  expect(screen.getByRole('heading', { level: 1 }).querySelector('.text-gradient')?.textContent).toBe('私人碎碎念')
  expect(document.querySelector('.landing-root .glass')).toBeTruthy()
  expect(document.querySelector('.landing-root .grid-bg .anim-float')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Microsoft Store 官方商店（推荐）' }).getAttribute('href')).toBe('https://apps.microsoft.com/detail/9P3PX3SNG1LF')
  expect(screen.getByRole('link', { name: '下载 Windows 安装包' }).getAttribute('href')).toBe('/downloads/desktop/BBTalk-Setup-latest.exe')
  const releaseLinks = screen.getAllByRole('link', { name: 'GitHub Releases' }).map(el => el.getAttribute('href'))
  expect(releaseLinks).toContain('https://github.com/cone387/BBTalk/releases/tag/desktop-stable')
  expect(releaseLinks).toContain('https://github.com/cone387/BBTalk/releases/tag/android-stable')
  expect(screen.getByRole('link', { name: 'App Store 官方商店（推荐）' }).getAttribute('href')).toBe('https://apps.apple.com/app/id6762428762')
  expect(screen.getByRole('link', { name: '下载 Android 安装包（APK）' }).getAttribute('href')).toBe('/downloads/android/BBTalk-latest.apk')
  expect(screen.getByText(/Web 支持上传和播放音频附件，暂不提供内置录音/)).toBeTruthy()
  expect(screen.getByText(/服务器、域名与存储费用/)).toBeTruthy()
  expect(screen.getByRole('link', { name: '隐私政策' }).getAttribute('href')).toBe('/privacy-policy/')
  expect(screen.queryByText('永久免费')).toBeNull()
  const demoVideo = screen.getByLabelText('BBTalk 21 秒产品宣传视频')
  expect(demoVideo.getAttribute('preload')).toBe('none')
  expect(demoVideo.getAttribute('poster')).toBeTruthy()
  expect(screen.getByRole('button', { name: '播放 BBTalk 21 秒产品宣传视频' })).toBeTruthy()
})

it('keeps application links inside the deployment basename and restores the app title on exit', () => {
  document.title = 'My BBTalk'
  render(<MemoryRouter basename="/notes" initialEntries={['/notes/about']}
    future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <Routes>
      <Route path="/about" element={<LandingPage />} />
      <Route path="/app" element={<div>Application</div>} />
    </Routes>
  </MemoryRouter>)
  expect(document.title).toBe('BBTalk · 你的私人碎碎念 — 防偷窥锁屏 · 开源自托管个人微博与多端笔记')
  const entry = screen.getByRole('link', { name: '立即开始', exact: true })
  expect(entry.getAttribute('href')).toBe('/notes/app')
  fireEvent.click(entry)
  expect(screen.getByText('Application')).toBeTruthy()
  expect(document.title).toBe('My BBTalk')
})

it('highlights active navigation item on click and automatically follows page scroll', () => {
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(cb => {
    cb(0)
    return 1
  })
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><LandingPage /></MemoryRouter>)

  const sectionTops: Record<string, number> = {
    demo: 600,
    screens: 1400,
    features: 2200,
    privacy: 3000,
    deploy: 3800,
    download: 4600,
    faq: 5400,
  }
  for (const [id, top] of Object.entries(sectionTops)) {
    const el = document.getElementById(id)!
    vi.spyOn(el, 'getBoundingClientRect').mockImplementation(() => ({
      top: sectionTops[id],
      bottom: sectionTops[id] + 600,
      left: 0,
      right: 1200,
      width: 1200,
      height: 600,
      x: 0,
      y: sectionTops[id],
      toJSON: () => ({}),
    }))
  }

  const demoLink = screen.getByRole('link', { name: '演示' })
  const featuresLink = screen.getByRole('link', { name: '特色' })
  const faqLink = screen.getByRole('link', { name: 'FAQ' })

  // At top of Hero, no section nav link is active
  act(() => { fireEvent.scroll(window) })
  expect(demoLink.getAttribute('aria-current')).toBeNull()

  // Scroll into #features section
  sectionTops.demo = -1400
  sectionTops.screens = -600
  sectionTops.features = 120
  sectionTops.privacy = 900
  act(() => { fireEvent.scroll(window) })
  expect(featuresLink.getAttribute('aria-current')).toBe('location')
  expect(featuresLink.className).toContain('is-active')
  expect(demoLink.getAttribute('aria-current')).toBeNull()

  // Click FAQ directly sets active immediately
  fireEvent.click(faqLink)
  expect(faqLink.getAttribute('aria-current')).toBe('location')
  expect(faqLink.className).toContain('is-active')
  expect(featuresLink.getAttribute('aria-current')).toBeNull()
})

it('shows the ICP filing link to MIIT only when VITE_SITE_ICP is configured', () => {
  const { unmount } = render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><LandingPage /></MemoryRouter>)
  expect(screen.queryByRole('link', { name: /ICP备/ })).toBeNull()
  unmount()

  window.__BBTALK_CONFIG__ = { VITE_SITE_ICP: '皖ICP备19000876号-4' }
  try {
    render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><LandingPage /></MemoryRouter>)
    const icpLink = screen.getByRole('link', { name: '皖ICP备19000876号-4' })
    expect(icpLink.getAttribute('href')).toBe('https://beian.miit.gov.cn/')
    expect(icpLink.getAttribute('target')).toBe('_blank')
  } finally {
    delete window.__BBTALK_CONFIG__
  }
})

it('shows one-click demo CTA when VITE_DEMO_URL is configured or policy enables demo login', async () => {
  window.__BBTALK_CONFIG__ = { VITE_DEMO_URL: 'https://demo.bbtalk.space/demo' }
  try {
    const { unmount } = render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><LandingPage /></MemoryRouter>)
    const demoLink = screen.getByTestId('landing-demo-cta')
    expect(demoLink.tagName).toBe('A')
    expect(demoLink.getAttribute('href')).toBe('https://demo.bbtalk.space/demo')
    unmount()
  } finally {
    delete window.__BBTALK_CONFIG__
  }

  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      registration_enabled: false,
      email_code_enabled: false,
      email_verification_required: false,
      password_recovery_enabled: false,
      demo_login_enabled: true,
    }),
  }))
  try {
    render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><LandingPage /></MemoryRouter>)
    const demoButton = await screen.findByTestId('landing-demo-cta')
    expect(demoButton.tagName).toBe('BUTTON')
    expect(demoButton.textContent).toContain('一键体验 Demo')
    const navDemoButton = screen.getByTestId('landing-nav-demo-cta')
    expect(navDemoButton.textContent).toContain('在线体验')
  } finally {
    vi.unstubAllGlobals()
  }
})
