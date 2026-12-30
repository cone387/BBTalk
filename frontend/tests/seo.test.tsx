import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderLandingMarkup, renderPageMarkup } from '../src/entry-prerender'

const frontendDir = path.resolve(__dirname, '..')

describe('static SEO assets and metadata', () => {
  it('configures complete SEO metadata, privacy-lock keywords, hreflang, Open Graph, and valid JSON-LD in index.html', () => {
    const html = readFileSync(path.join(frontendDir, 'index.html'), 'utf8')
    expect(html).toContain('<title>BBTalk · 你的私人碎碎念 — 防偷窥锁屏')
    expect(html).toContain('rel="canonical" href="https://bbtalk.space/"')
    expect(html).toContain('hreflang="en" href="https://bbtalk.space/en"')
    expect(html).toContain('href="/favicon.ico"')
    expect(html).toContain('href="/apple-touch-icon.png"')
    expect(html).toContain('property="og:title"')
    expect(html).toContain('property="og:image" content="https://bbtalk.space/og-cover.jpg"')
    expect(html).toContain('name="twitter:card" content="summary_large_image"')

    const ldMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)
    expect(ldMatch).toBeTruthy()
    const ld = JSON.parse(ldMatch![1])
    const types = ld['@graph'].map((node: { '@type': string }) => node['@type'])
    expect(types).toEqual(expect.arrayContaining(['WebSite', 'SoftwareApplication', 'FAQPage']))
  })

  it('ships robots.txt, deduplicated sitemap.xml, llms.txt, icons, and og-cover.jpg in public/', () => {
    const robots = readFileSync(path.join(frontendDir, 'public/robots.txt'), 'utf8')
    expect(robots).toContain('Sitemap: https://bbtalk.space/sitemap.xml')
    expect(robots).toContain('Disallow: /api/')
    expect(robots).toContain('Disallow: /login')
    expect(robots).toContain('Disallow: /settings')

    const sitemap = readFileSync(path.join(frontendDir, 'public/sitemap.xml'), 'utf8')
    expect(sitemap).toContain('<loc>https://bbtalk.space/</loc>')
    expect(sitemap).not.toContain('<loc>https://bbtalk.space/about</loc>')
    expect(sitemap).toContain('<loc>https://bbtalk.space/en</loc>')
    expect(sitemap).toContain('<loc>https://bbtalk.space/deploy</loc>')
    expect(sitemap).toContain('<loc>https://bbtalk.space/compare</loc>')
    expect(sitemap).toContain('<loc>https://bbtalk.space/support/</loc>')
    expect(sitemap).toContain('<loc>https://bbtalk.space/privacy-policy/</loc>')
    expect(sitemap).toContain('<lastmod>')

    const llms = readFileSync(path.join(frontendDir, 'public/llms.txt'), 'utf8')
    expect(llms).toContain('Privacy Blur Lock')
    expect(llms).toContain('https://bbtalk.space')

    expect(existsSync(path.join(frontendDir, 'public/og-cover.jpg'))).toBe(true)
    expect(existsSync(path.join(frontendDir, 'public/favicon.ico'))).toBe(true)
    expect(existsSync(path.join(frontendDir, 'public/apple-touch-icon.png'))).toBe(true)
    expect(existsSync(path.join(frontendDir, 'public/7c9e4b2a8f1d6035a4e9b1c2d8f03761.txt'))).toBe(true)
  })

  it('prerenders the landing page and SEO specialty pages without browser globals', () => {
    const markup = renderLandingMarkup('/about')
    expect(markup).toContain('<h1')
    expect(markup).toContain('私人碎碎念')
    expect(markup).toContain('都值得被记住')
    expect(markup).toContain('防偷窥锁屏')
    expect(markup).toContain('https://apps.apple.com/app/id6762428762')
    expect(markup).toContain('https://apps.microsoft.com/detail/9P3PX3SNG1LF')
    expect(markup).toContain('/deploy')
    expect(markup).toContain('/compare')
    expect(markup).toContain('/en')
    expect(markup).toContain('/privacy-policy/')
    expect(markup).toContain('/support/')
    expect(markup).toContain('data-bbtalk-icp="true"')

    const deployMarkup = renderPageMarkup('deploy', '/deploy')
    expect(deployMarkup).toContain('BBTalk 自托管部署指南')
    expect(deployMarkup).toContain('ghcr.io/cone387/bbtalk:latest')

    const compareMarkup = renderPageMarkup('compare', '/compare')
    expect(compareMarkup).toContain('Flomo')
    expect(compareMarkup).toContain('Memos')
    expect(compareMarkup).toContain('防偷窥锁屏')

    const enMarkup = renderPageMarkup('en', '/en')
    expect(enMarkup).toContain('Privacy Blur Lock')
    expect(enMarkup).toContain('Locked Quick-Compose')
  })
})

describe('route-level robots meta, canonical deduplication, and 404 fallback', () => {
  const initAuth = vi.hoisted(() => vi.fn())
  vi.mock('../src/services/api/welcomeApi', () => ({ welcomeApi: { next: async () => ({ quote: null }) } }))
  vi.mock('../src/services/auth', () => ({
    initAuth,
    getCurrentUser: () => null,
    getAccessToken: () => null,
    refreshAccessToken: vi.fn(),
    logout: vi.fn(),
  }))
  vi.mock('../src/pages/LoginPage', () => ({ default: () => <div>登录页</div> }))

  beforeEach(() => {
    vi.resetModules()
    localStorage.clear()
    initAuth.mockResolvedValue(false)
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', { value: vi.fn(), configurable: true })
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const canonical = document.createElement('link')
    canonical.rel = 'canonical'
    canonical.href = 'https://bbtalk.space/'
    document.head.appendChild(canonical)
  })

  afterEach(() => {
    cleanup()
    history.pushState({}, '', '/')
    document.querySelectorAll('meta[name="robots"], link[rel="canonical"]').forEach(el => el.remove())
  })

  it('canonicalizes /about to / and marks SEO pages indexable while keeping private/unknown routes noindex', async () => {
    history.pushState({}, '', '/about')
    const { default: App } = await import('../src/App')
    const view1 = render(<App />)
    await waitFor(() => {
      expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('index, follow')
      expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://bbtalk.space/')
    })
    view1.unmount()

    history.pushState({}, '', '/deploy')
    const view2 = render(<App />)
    await waitFor(() => {
      expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('index, follow')
      expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://bbtalk.space/deploy')
    })
    view2.unmount()

    history.pushState({}, '', '/login')
    const view3 = render(<App />)
    await waitFor(() => {
      expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex, nofollow')
    })
    view3.unmount()

    history.pushState({}, '', '/this-route-does-not-exist')
    render(<App />)
    expect(await screen.findByRole('heading', { name: '页面不存在' })).toBeTruthy()
    expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex, nofollow')
  })
})
