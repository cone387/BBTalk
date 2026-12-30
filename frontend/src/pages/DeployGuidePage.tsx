import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { BrandMark } from '../components/AppBrand'
import Icon from '../components/ui/Icon'
import { getPublicSetting, MIIT_BEIAN_URL } from '../config'
import { useTheme } from '../theme/ThemeContext'
import './LandingPage.css'

export const DEPLOY_PAGE_TITLE = 'BBTalk Docker 自托管部署指南 — 一行命令搭建防偷窥私人碎碎念'

export default function DeployGuidePage() {
  const { isDark, setThemePreference } = useTheme()
  const siteIcp = getPublicSetting('VITE_SITE_ICP').trim()

  useEffect(() => {
    const previousTitle = document.title
    document.title = DEPLOY_PAGE_TITLE
    return () => { document.title = previousTitle }
  }, [])

  return (
    <div className="landing-root">
      <a href="#deploy-main" className="landing-skip">跳到主要内容</a>

      <header className="glass sticky top-0 z-50 border-b border-black/5">
        <nav aria-label="部署指南导航" className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link to="/" aria-label="返回 BBTalk 首页" className="flex items-center gap-2.5">
            <BrandMark className="w-9 h-9 shrink-0 drop-shadow-sm" gradientId="deploy-nav-coral" />
            <span className="text-lg font-semibold tracking-tight">BBTalk</span>
          </Link>
          <div className="hidden sm:flex items-center gap-1.5 text-sm">
            <Link to="/" className="landing-nav-link">首页</Link>
            <Link to="/deploy" aria-current="page" className="landing-nav-link is-active">自托管指南</Link>
            <Link to="/compare" className="landing-nav-link">产品对比</Link>
            <Link to="/en" className="landing-nav-link">English</Link>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setThemePreference(isDark ? 'light' : 'dark')}
              aria-label={isDark ? '切换到浅色模式' : '切换到深色模式'}
              className="app-icon-button !min-h-9 !min-w-9 rounded-full"
            >
              <Icon className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                {isDark
                  ? <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v2m0 14v2m9-9h-2M5 12H3m15.364-6.364-1.414 1.414M7.05 16.95l-1.414 1.414m12.728 0-1.414-1.414M7.05 7.05 5.636 5.636M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
                  : <path strokeLinecap="round" strokeLinejoin="round" d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" />}
              </Icon>
            </button>
            <Link to="/app" className="landing-cta-primary text-sm font-medium px-4 py-2 rounded-full transition">
              进入 BBTalk
            </Link>
          </div>
        </nav>
      </header>

      <main id="deploy-main">
        <section className="grid-bg py-16 md:py-24 border-b" style={{ borderColor: 'var(--lp-border)' }}>
          <div className="max-w-4xl mx-auto px-6">
            <span className="inline-flex items-center gap-2 text-xs font-medium px-3 py-1.5 rounded-full ring-1" style={{ color: '#0052A3', background: '#EFF6FF', borderColor: '#DBEAFE' }}>
              Docker 单容器 · SQLite / PostgreSQL / MySQL · 本地 &amp; S3 存储
            </span>
            <h1 className="mt-5 text-3xl sm:text-5xl font-bold tracking-tight leading-tight">
              BBTalk 自托管部署指南
            </h1>
            <p className="mt-4 text-base md:text-lg leading-relaxed max-w-2xl" style={{ color: 'var(--lp-muted)' }}>
              一行 Docker 命令即可在自己的 NAS、VPS 或云服务器上搭建带「防偷窥锁屏与锁定态速记」的私人碎碎念服务，
              官方 Web、iOS（App Store）、Windows（Microsoft Store）与 Android 四端均可直接连接你的自建地址。
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#single-container" className="landing-cta-primary inline-flex items-center px-5 py-2.5 rounded-2xl text-sm font-medium transition">
                一行 Docker 启动
              </a>
              <a href="#compose" className="landing-cta-secondary inline-flex items-center px-5 py-2.5 rounded-2xl text-sm font-medium transition">
                Docker Compose
              </a>
              <a href="https://github.com/cone387/BBTalk" target="_blank" rel="noopener noreferrer" className="landing-cta-secondary inline-flex items-center px-5 py-2.5 rounded-2xl text-sm font-medium transition">
                GitHub 源码
              </a>
            </div>
          </div>
        </section>

        <section id="single-container" className="py-16">
          <div className="max-w-4xl mx-auto px-6 space-y-12">
            <div>
              <h2 className="text-2xl md:text-3xl font-bold tracking-tight">1. 单容器一行命令部署（最快上手）</h2>
              <p className="mt-3 text-sm md:text-base leading-relaxed" style={{ color: 'var(--lp-muted)' }}>
                单容器镜像内置正式 Web 前端、FastAPI 后端与 Nginx，默认使用零配置 SQLite 数据库，数据全部持久化在 <code>/app/data</code>：
              </p>
              <pre className="mt-4 overflow-x-auto rounded-2xl p-5 text-xs sm:text-sm font-mono leading-relaxed text-emerald-300" style={{ background: '#0B0B0E' }}>
{`docker run -d \\
  --name bbtalk \\
  --restart unless-stopped \\
  -p 4010:4010 \\
  -v bbtalk_data:/app/data \\
  ghcr.io/cone387/bbtalk:latest`}
              </pre>
              <p className="mt-4 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>
                启动后打开 <code>http://你的服务器IP:4010</code>。首次启动会自动生成随机管理员密码并保存在凭据文件中（不打印在启动日志里），执行以下命令查看初始登录凭据：
              </p>
              <pre className="mt-3 overflow-x-auto rounded-2xl p-4 text-xs sm:text-sm font-mono leading-relaxed text-slate-200" style={{ background: '#0B0B0E' }}>
{`docker exec bbtalk cat /app/data/credentials/initial-admin.json`}
              </pre>
              <p className="mt-3 text-xs leading-relaxed" style={{ color: 'var(--lp-faint)' }}>
                安全提示：登录后请尽快在「设置 → 账号安全」修改初始密码，并删除初始凭据文件。
              </p>
            </div>

            <div id="compose">
              <h2 className="text-2xl md:text-3xl font-bold tracking-tight">2. 使用 Docker Compose 与常用配置</h2>
              <p className="mt-3 text-sm md:text-base leading-relaxed" style={{ color: 'var(--lp-muted)' }}>
                如需配置防偷窥超时时长、开启/关闭自助注册、连接外部 PostgreSQL/MySQL 或初始化演示账号，推荐使用 Docker Compose + 根目录 <code>.env</code>：
              </p>
              <pre className="mt-4 overflow-x-auto rounded-2xl p-5 text-xs sm:text-sm font-mono leading-relaxed text-slate-200" style={{ background: '#0B0B0E' }}>
{`git clone https://github.com/cone387/BBTalk.git
cd BBTalk
cp .env.example .env
# 按需编辑 .env 后启动
docker compose up -d`}
              </pre>
              <div className="mt-6 grid sm:grid-cols-2 gap-4">
                <div className="bg-white rounded-2xl p-5 border border-black/5">
                  <h3 className="font-semibold text-base">防偷窥锁屏默认超时</h3>
                  <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>
                    设置 <code>VITE_PRIVACY_TIMEOUT_MINUTES=5</code>（支持 1–60 分钟）。离开超时自动模糊内容，锁定状态下顶部输入框依然可以直接打字发布。
                  </p>
                </div>
                <div className="bg-white rounded-2xl p-5 border border-black/5">
                  <h3 className="font-semibold text-base">注册开关与安全限流</h3>
                  <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>
                    自助注册默认关闭（最适合个人私密实例）。如需开放给家人或朋友，设置 <code>REGISTRATION_ENABLED=true</code> 即可，登录与注册接口自带限流。
                  </p>
                </div>
                <div className="bg-white rounded-2xl p-5 border border-black/5">
                  <h3 className="font-semibold text-base">一键预置演示数据</h3>
                  <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>
                    设置 <code>CREATE_DEMO_USER=true</code>，首次启动自动生成 <code>demo@example.com / demo123</code>（含 240 条记录、19 个标签、320 条评论与 18 个真实附件）。
                  </p>
                </div>
                <div className="bg-white rounded-2xl p-5 border border-black/5">
                  <h3 className="font-semibold text-base">数据库与附件存储迁移</h3>
                  <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>
                    通过 <code>DATABASE_URL</code> 切换 SQLite / PostgreSQL / MySQL；附件支持本地存储与 S3 兼容对象存储（MinIO / R2 / OSS），支持在线互迁。
                  </p>
                </div>
              </div>
            </div>

            <div>
              <h2 className="text-2xl md:text-3xl font-bold tracking-tight">3. 备份恢复与多端连接</h2>
              <div className="mt-4 grid md:grid-cols-2 gap-4">
                <div className="bg-white rounded-2xl p-6 border border-black/5">
                  <h3 className="font-semibold text-base">完整数据导出与运行自检</h3>
                  <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>
                    在 Web 端「设置 → 数据管理」可随时导出 JSON 或含全部图片/音视频附件的完整 ZIP 备份，并在迁移新服务器时做清单完整性校验；「设置 → 运行状态」提供服务、存储与最近备份自检。
                  </p>
                </div>
                <div className="bg-white rounded-2xl p-6 border border-black/5">
                  <h3 className="font-semibold text-base">官方四端直连你的服务器</h3>
                  <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--lp-muted)' }}>
                    配置好 HTTPS 反向代理后，在 <a href="https://apps.apple.com/app/id6762428762" target="_blank" rel="noopener noreferrer" className="underline" style={{ color: '#0A84FF' }}>iOS App Store</a>、
                    <a href="https://apps.microsoft.com/detail/9P3PX3SNG1LF" target="_blank" rel="noopener noreferrer" className="underline" style={{ color: '#0A84FF' }}>Windows Microsoft Store</a> 或 Android 客户端填入你的域名即可登录同步。
                  </p>
                </div>
              </div>
              <div className="mt-6 flex flex-wrap gap-4 text-sm">
                <a href="https://github.com/cone387/BBTalk/blob/master/docs/image-deployment.md" target="_blank" rel="noopener noreferrer" className="font-medium hover:underline" style={{ color: '#0A84FF' }}>
                  查看完整镜像升级与回滚文档 →
                </a>
                <a href="https://github.com/cone387/BBTalk/blob/master/docs/configuration.md" target="_blank" rel="noopener noreferrer" className="font-medium hover:underline" style={{ color: '#0A84FF' }}>
                  查看全部 .env 配置说明 →
                </a>
                <Link to="/compare" className="font-medium hover:underline" style={{ color: '#0A84FF' }}>
                  查看 BBTalk 与 Flomo / Memos 对比 →
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="py-12 border-t" style={{ borderColor: 'var(--lp-border)' }}>
        <div className="max-w-5xl mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
            <BrandMark className="w-7 h-7 shrink-0" gradientId="deploy-footer-coral" />
            <span className="text-sm font-medium landing-ink">BBTalk</span>
            <span className="text-xs" style={{ color: 'var(--lp-faint)' }}>
              · © 2024-2026 cone387
              {siteIcp && (
                <>
                  {' · '}
                  <a href={MIIT_BEIAN_URL} target="_blank" rel="noopener noreferrer" className="hover:text-[#0A84FF]">
                    {siteIcp}
                  </a>
                </>
              )}
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-6 text-xs" style={{ color: 'var(--lp-muted)' }}>
            <Link to="/" className="hover:text-[#0A84FF]">首页</Link>
            <Link to="/compare" className="hover:text-[#0A84FF]">产品对比</Link>
            <Link to="/en" className="hover:text-[#0A84FF]">English</Link>
            <a href="https://github.com/cone387/BBTalk" target="_blank" rel="noopener noreferrer" className="hover:text-[#0A84FF]">GitHub</a>
            <a href="/support/" className="hover:text-[#0A84FF]">支持与反馈</a>
          </div>
        </div>
      </footer>
    </div>
  )
}
