import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import react from '@vitejs/plugin-react'
import { build } from 'vite'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const frontendDir = path.resolve(__dirname, '..')
const distDir = path.join(frontendDir, 'dist')
const assetsDir = path.join(distDir, 'assets')
const indexPath = path.join(distDir, 'index.html')

const siteUrl = (process.env.VITE_SITE_URL || 'https://bbtalk.space').replace(/\/+$/, '')
const basePath = normalizeBasePath(process.env.VITE_BASE_PATH || '/')

function normalizeBasePath(raw) {
  let normalized = raw.trim() || '/'
  if (!normalized.startsWith('/')) normalized = `/${normalized}`
  if (!normalized.endsWith('/')) normalized = `${normalized}/`
  return normalized
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function findLandingAssetTags() {
  if (!existsSync(assetsDir)) return ''
  const files = readdirSync(assetsDir)
  const landingCss = files.filter(file => /^LandingPage-.*\.css$/.test(file)).sort()
  const landingJs = files.filter(file => /^LandingPage-.*\.js$/.test(file)).sort()
  const tags = []
  for (const file of landingCss) {
    tags.push(`    <link rel="stylesheet" crossorigin href="${basePath}assets/${file}">`)
  }
  for (const file of landingJs) {
    tags.push(`    <link rel="modulepreload" crossorigin href="${basePath}assets/${file}">`)
  }
  return tags.join('\n')
}

function assertRenderedAssetsExist(markup) {
  const prefix = `${basePath}assets/`
  const matcher = new RegExp(`(?:src|href|poster)="${escapeRegExp(prefix)}([^"]+)"`, 'g')
  const missing = []
  for (const match of markup.matchAll(matcher)) {
    const assetFile = path.join(assetsDir, match[1])
    if (!existsSync(assetFile)) {
      missing.push(match[1])
    }
  }
  if (missing.length > 0) {
    throw new Error(`Prerendered landing markup references missing built assets: ${missing.join(', ')}`)
  }
}

function replaceMetaUrls(html, canonicalUrl) {
  return html
    .replace(
      /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
      `<link rel="canonical" href="${canonicalUrl}" />`,
    )
    .replace(
      /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:url" content="${canonicalUrl}" />`,
    )
}

function injectHeadTags(html, extraHead) {
  if (!extraHead.trim()) return html
  return html.replace('</head>', `${extraHead}\n  </head>`)
}

function replaceRootContent(html, innerHtml) {
  const rootPattern = /<div id="root">[\s\S]*?<\/div>\s*(?=<script\b)/
  if (!rootPattern.test(html)) {
    throw new Error('Could not locate #root placeholder in dist/index.html')
  }
  return html.replace(rootPattern, `<div id="root">\n${innerHtml}\n    </div>\n    `)
}

async function run() {
  if (!existsSync(indexPath)) {
    throw new Error(`Expected built HTML at ${indexPath}. Run vite build before prerender.`)
  }

  const cacheParent = path.join(frontendDir, 'node_modules', '.cache')
  mkdirSync(cacheParent, { recursive: true })
  const tempDir = mkdtempSync(path.join(cacheParent, 'bbtalk-prerender-'))
  try {
    await build({
      root: frontendDir,
      base: basePath,
      configFile: false,
      plugins: [react()],
      resolve: {
        alias: {
          '@': path.join(frontendDir, 'src'),
        },
      },
      logLevel: 'silent',
      build: {
        ssr: path.join(frontendDir, 'src/entry-prerender.tsx'),
        outDir: tempDir,
        emptyOutDir: true,
        ssrEmitAssets: false,
        manifest: false,
        assetsDir: 'assets',
        rollupOptions: {
          output: {
            format: 'es',
            entryFileNames: 'entry-prerender.mjs',
          },
        },
      },
    })

    const entryUrl = pathToFileURL(path.join(tempDir, 'entry-prerender.mjs')).href
    const { renderLandingMarkup } = await import(entryUrl)
    const rootMarkup = renderLandingMarkup('/')
    const aboutMarkup = renderLandingMarkup('/about')

    assertRenderedAssetsExist(rootMarkup)
    assertRenderedAssetsExist(aboutMarkup)

    const baseIndexHtml = readFileSync(indexPath, 'utf8')
    const landingAssetTags = findLandingAssetTags()

    // /about: always renders the product landing page (even when logged in).
    let aboutHtml = replaceMetaUrls(baseIndexHtml, `${siteUrl}/about`)
    aboutHtml = injectHeadTags(aboutHtml, landingAssetTags)
    aboutHtml = replaceRootContent(aboutHtml, aboutMarkup)
    writeFileSync(path.join(distDir, 'about.html'), aboutHtml, 'utf8')

    // /: anonymous visitors and search crawlers immediately see the full landing page,
    // while signed-in sessions switch to the loading shell before first paint.
    const sessionGuard = [
      landingAssetTags,
      '    <script>(function(){try{if(localStorage.getItem(\'bbtalk_access_token\')||window.__POWERED_BY_WUJIE__){document.documentElement.classList.add(\'bbtalk-session-boot\')}}catch(e){}})();</script>',
      '    <style>.bbtalk-session-boot #seo-prerender{display:none!important}html:not(.bbtalk-session-boot) #app-loading{display:none!important}</style>',
    ].filter(Boolean).join('\n')

    const loadingFallback = [
      '      <div id="seo-prerender">',
      rootMarkup,
      '      </div>',
      '      <div id="app-loading">',
      '        <div class="app-loading-spinner"></div>',
      '        <div class="app-loading-text">加载中...</div>',
      '      </div>',
    ].join('\n')

    let landingHtml = replaceMetaUrls(baseIndexHtml, `${siteUrl}/`)
    landingHtml = injectHeadTags(landingHtml, sessionGuard)
    landingHtml = replaceRootContent(landingHtml, loadingFallback)
    writeFileSync(path.join(distDir, 'landing.html'), landingHtml, 'utf8')

    console.log(`[prerender] Generated dist/landing.html and dist/about.html (${rootMarkup.length} bytes)`)
  } finally {
    rmSync(tempDir, { recursive: true, force: true })
  }
}

await run()
