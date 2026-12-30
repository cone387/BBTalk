import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderLandingMarkup } from '../src/entry-prerender'

const frontendDir = path.resolve(__dirname, '..')

describe('static SEO assets and metadata', () => {
  it('configures complete SEO metadata, Open Graph, and valid JSON-LD in index.html', () => {
    const html = readFileSync(path.join(frontendDir, 'index.html'), 'utf8')
    expect(html).toContain('<title>BBTalk · 你的私人碎碎念')
    expect(html).toContain('rel="canonical" href="https://bbtalk.space/"')
    expect(html).toContain('property="og:title"')
    expect(html).toContain('property="og:image" content="https://bbtalk.space/og-cover.jpg"')
    expect(html).toContain('name="twitter:card" content="summary_large_image"')

    const ldMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)
    expect(ldMatch).toBeTruthy()
    const ld = JSON.parse(ldMatch![1])
    const types = ld['@graph'].map((node: { '@type': string }) => node['@type'])
    expect(types).toEqual(expect.arrayContaining(['WebSite', 'SoftwareApplication', 'FAQPage']))
  })

  it('ships robots.txt, sitemap.xml, and og-cover.jpg in public/', () => {
    const robots = readFileSync(path.join(frontendDir, 'public/robots.txt'), 'utf8')
    expect(robots).toContain('Sitemap: https://bbtalk.space/sitemap.xml')
    expect(robots).toContain('Disallow: /api/')
    expect(robots).toContain('Disallow: /login')
    expect(robots).toContain('Disallow: /settings')

    const sitemap = readFileSync(path.join(frontendDir, 'public/sitemap.xml'), 'utf8')
    expect(sitemap).toContain('<loc>https://bbtalk.space/</loc>')
    expect(sitemap).toContain('<loc>https://bbtalk.space/about</loc>')
    expect(sitemap).toContain('<loc>https://bbtalk.space/support/</loc>')
    expect(sitemap).toContain('<loc>https://bbtalk.space/privacy-policy/</loc>')

    expect(existsSync(path.join(frontendDir, 'public/og-cover.jpg'))).toBe(true)
  })

  it('prerenders the full landing page markup without browser globals', () => {
    const markup = renderLandingMarkup('/about')
    expect(markup).toContain('<h1')
    expect(markup).toContain('私人碎碎念')
    expect(markup).toContain('都值得被记住')
    expect(markup).toContain('https://apps.apple.com/app/id6762428762')
    expect(markup).toContain('https://apps.microsoft.com/detail/9P3PX3SNG1LF')
    expect(markup).toContain('/privacy-policy/')
    expect(markup).toContain('/support/')
    expect(markup).toContain('data-bbtalk-icp="true"')
  })
})

describe('route-level robots meta and 404 fallback', () => {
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
  })

  afterEach(() => {
    cleanup()
    history.pushState({}, '', '/')
    document.querySelectorAll('meta[name="robots"]').forEach(el => el.remove())
  })

  it('marks private routes as noindex and renders a 404 page for unknown paths', async () => {
    history.pushState({}, '', '/login')
    const { default: App } = await import('../src/App')
    const view = render(<App />)
    await waitFor(() => {
      expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex, nofollow')
    })
    view.unmount()

    history.pushState({}, '', '/this-route-does-not-exist')
    render(<App />)
    expect(await screen.findByRole('heading', { name: '页面不存在' })).toBeTruthy()
    expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex, nofollow')
  })
})
