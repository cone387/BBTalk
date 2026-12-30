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

function escapeAttr(value) {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function findPageAssetTags(chunkPrefixes) {
  if (!existsSync(assetsDir)) return ''
  const files = readdirSync(assetsDir)
  const cssFiles = new Set()
  const jsFiles = new Set()
  for (const prefix of chunkPrefixes) {
    const cssRe = new RegExp(`^${escapeRegExp(prefix)}-.*\\.css$`)
    const jsRe = new RegExp(`^${escapeRegExp(prefix)}-.*\\.js$`)
    for (const file of files) {
      if (cssRe.test(file)) cssFiles.add(file)
      if (jsRe.test(file)) jsFiles.add(file)
    }
  }
  const tags = []
  for (const file of [...cssFiles].sort()) {
    tags.push(`    <link rel="stylesheet" crossorigin href="${basePath}assets/${file}">`)
  }
  for (const file of [...jsFiles].sort()) {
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
    throw new Error(`Prerendered markup references missing built assets: ${missing.join(', ')}`)
  }
}

function applyPageMetadata(html, meta) {
  let out = html
  if (meta.lang) {
    out = out.replace(/<html\s+lang="[^"]*"/i, `<html lang="${escapeAttr(meta.lang)}"`)
  }
  if (meta.title) {
    out = out
      .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeAttr(meta.title)}</title>`)
      .replace(/<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${escapeAttr(meta.title)}" />`)
      .replace(/<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:title" content="${escapeAttr(meta.title)}" />`)
  }
  if (meta.description) {
    out = out
      .replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i, `<meta name="description" content="${escapeAttr(meta.description)}" />`)
      .replace(/<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:description" content="${escapeAttr(meta.description)}" />`)
      .replace(/<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:description" content="${escapeAttr(meta.description)}" />`)
  }
  if (meta.keywords) {
    out = out.replace(
      /<meta\s+name="keywords"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="keywords" content="${escapeAttr(meta.keywords)}" />`,
    )
  }
  if (meta.locale) {
    out = out.replace(
      /<meta\s+property="og:locale"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:locale" content="${escapeAttr(meta.locale)}" />`,
    )
  }
  if (meta.canonicalUrl) {
    out = out
      .replace(/<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i, `<link rel="canonical" href="${escapeAttr(meta.canonicalUrl)}" />`)
      .replace(/<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:url" content="${escapeAttr(meta.canonicalUrl)}" />`)
  }
  if (meta.jsonLd) {
    out = out.replace(
      /<script type="application\/ld\+json">[\s\S]*?<\/script>/i,
      `<script type="application/ld+json">\n${JSON.stringify(meta.jsonLd, null, 2)}\n    </script>`,
    )
  }
  return out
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
    const { renderLandingMarkup, renderPageMarkup } = await import(entryUrl)
    const rootMarkup = renderLandingMarkup('/')
    const aboutMarkup = renderLandingMarkup('/about')
    const deployMarkup = renderPageMarkup('deploy', '/deploy')
    const compareMarkup = renderPageMarkup('compare', '/compare')
    const enMarkup = renderPageMarkup('en', '/en')

    for (const markup of [rootMarkup, aboutMarkup, deployMarkup, compareMarkup, enMarkup]) {
      assertRenderedAssetsExist(markup)
    }

    const baseIndexHtml = readFileSync(indexPath, 'utf8')
    const landingAssetTags = findPageAssetTags(['LandingPage'])

    // /about: always renders the product landing page (even when logged in),
    // but canonicalizes to / so crawlers never treat / and /about as competing duplicates.
    let aboutHtml = applyPageMetadata(baseIndexHtml, { canonicalUrl: `${siteUrl}/` })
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

    let landingHtml = applyPageMetadata(baseIndexHtml, { canonicalUrl: `${siteUrl}/` })
    landingHtml = injectHeadTags(landingHtml, sessionGuard)
    landingHtml = replaceRootContent(landingHtml, loadingFallback)
    writeFileSync(path.join(distDir, 'landing.html'), landingHtml, 'utf8')

    // /deploy: Docker & self-hosting guide
    const deployAssetTags = findPageAssetTags(['LandingPage', 'DeployGuidePage'])
    let deployHtml = applyPageMetadata(baseIndexHtml, {
      lang: 'zh-CN',
      title: 'BBTalk Docker 自托管部署指南 — 一行命令搭建防偷窥私人碎碎念',
      description: '一行 Docker 命令在 NAS 或 VPS 上部署开源防偷窥个人微博 BBTalk：支持 SQLite/PostgreSQL/MySQL、本地与 S3 在线迁移、JSON/ZIP 备份恢复及四端官方客户端连接。',
      keywords: 'BBTalk Docker 部署, 开源自托管碎碎念, NAS 个人微博部署, Docker Compose 笔记, S3 存储迁移, 防偷窥笔记自部署',
      canonicalUrl: `${siteUrl}/deploy`,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'HowTo',
        name: '使用 Docker 单容器自托管部署 BBTalk 私人碎碎念',
        description: '通过一行 Docker 命令启动包含前端、后端与 Nginx 的 BBTalk 自托管服务并获取初始管理员密码。',
        step: [
          {
            '@type': 'HowToStep',
            name: '启动 BBTalk 单容器',
            text: '运行 docker run -d --name bbtalk -p 4010:4010 -v bbtalk_data:/app/data ghcr.io/cone387/bbtalk:latest',
          },
          {
            '@type': 'HowToStep',
            name: '获取初始管理员凭据',
            text: '运行 docker exec bbtalk cat /app/data/credentials/initial-admin.json 获取初始邮箱与随机密码，登录后修改密码。',
          },
          {
            '@type': 'HowToStep',
            name: '连接官方多端客户端',
            text: '配置 HTTPS 反向代理后，在 Web、App Store iOS、Microsoft Store Windows 或 Android 客户端填入自建域名同步记录。',
          },
        ],
      },
    })
    deployHtml = injectHeadTags(deployHtml, deployAssetTags)
    deployHtml = replaceRootContent(deployHtml, deployMarkup)
    writeFileSync(path.join(distDir, 'deploy.html'), deployHtml, 'utf8')

    // /compare: BBTalk vs Flomo / Memos & Anti-Peep highlight
    const compareAssetTags = findPageAssetTags(['LandingPage', 'ComparePage'])
    let compareHtml = applyPageMetadata(baseIndexHtml, {
      lang: 'zh-CN',
      title: 'BBTalk 对比 Flomo / Memos — 开源自托管防偷窥私人碎碎念选型',
      description: '客观对比 BBTalk 与 Flomo、Memos：重点解析工位防偷窥锁屏与锁定态直接速记、官方 Web/iOS/Windows/Android 四端客户端、本地与 S3 在线迁移及数据备份能力。',
      keywords: 'Flomo 开源替代, Memos 替代, BBTalk 对比 Flomo, BBTalk 对比 Memos, 防偷窥笔记软件, 工位防偷窥锁屏, 开源自托管私人微博',
      canonicalUrl: `${siteUrl}/compare`,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: 'BBTalk 与 Flomo、Memos 最大的区别是什么？',
            acceptedAnswer: {
              '@type': 'Answer',
              text: 'BBTalk 兼具 MIT 开源自托管与官方维护的四端客户端（Web / iOS App Store / Windows Microsoft Store / Android APK），并首创工位防偷窥锁屏 + 锁定态无需解锁直接速记发布体验，同时支持本地与 S3 在线迁移和含附件 ZIP 备份。',
            },
          },
          {
            '@type': 'Question',
            name: 'BBTalk（bbtalk.space）与早期静态博客插件 BBtalkJS 有关系吗？',
            acceptedAnswer: {
              '@type': 'Answer',
              text: '没有关系。BBTalk（cone387/BBTalk）是独立开发的开源全端自托管个人微博应用，不依赖 LeanCloud，支持一行 Docker 独立部署。',
            },
          },
        ],
      },
    })
    compareHtml = injectHeadTags(compareHtml, compareAssetTags)
    compareHtml = replaceRootContent(compareHtml, compareMarkup)
    writeFileSync(path.join(distDir, 'compare.html'), compareHtml, 'utf8')

    // /en: Official English landing page
    const enAssetTags = findPageAssetTags(['LandingPage', 'EnglishLandingPage'])
    let enHtml = applyPageMetadata(baseIndexHtml, {
      lang: 'en',
      locale: 'en_US',
      title: 'BBTalk — Self-Hosted Private Microblog & Notes with Privacy Blur Lock',
      description: 'Open-source, self-hosted personal microblog and fleeting-notes app featuring automatic Privacy Blur Lock with locked quick-compose, one-line Docker deploy, S3 storage migration, and official Web, iOS, Windows & Android apps.',
      keywords: 'BBTalk, self-hosted microblog, open source flomo alternative, memos alternative mobile app, privacy blur lock notes, docker self-hosted notes, private personal microblog',
      canonicalUrl: `${siteUrl}/en`,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        name: 'BBTalk',
        applicationCategory: 'ProductivityApplication',
        operatingSystem: 'Web, Windows, iOS, Android',
        url: `${siteUrl}/en`,
        inLanguage: 'en',
        isAccessibleForFree: true,
        description: 'Open-source, self-hosted private microblog and notes app with automatic Privacy Blur Lock, locked quick-compose, and official Web, iOS, Windows, and Android clients.',
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
        sameAs: [
          'https://github.com/cone387/BBTalk',
          'https://apps.apple.com/app/id6762428762',
          'https://apps.microsoft.com/detail/9P3PX3SNG1LF',
        ],
      },
    })
    enHtml = injectHeadTags(enHtml, enAssetTags)
    enHtml = replaceRootContent(enHtml, enMarkup)
    writeFileSync(path.join(distDir, 'en.html'), enHtml, 'utf8')

    console.log(
      `[prerender] Generated landing.html (${rootMarkup.length}B), about.html, deploy.html (${deployMarkup.length}B), compare.html (${compareMarkup.length}B), en.html (${enMarkup.length}B)`,
    )
  } finally {
    rmSync(tempDir, { recursive: true, force: true })
  }
}

await run()
