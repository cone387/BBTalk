import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { BrandMark } from '../components/AppBrand'
import Icon from '../components/ui/Icon'
import { getPublicSetting, MIIT_BEIAN_URL } from '../config'
import { useTheme } from '../theme/ThemeContext'
import './LandingPage.css'

export const COMPARE_PAGE_TITLE = 'BBTalk 对比 Flomo / Memos — 开源自托管防偷窥私人碎碎念选型'

export default function ComparePage() {
  const { isDark, setThemePreference } = useTheme()
  const siteIcp = getPublicSetting('VITE_SITE_ICP').trim()

  useEffect(() => {
    const previousTitle = document.title
    document.title = COMPARE_PAGE_TITLE
    return () => { document.title = previousTitle }
  }, [])

  return (
    <div className="landing-root">
      <a href="#compare-main" className="landing-skip">跳到主要内容</a>

      <header className="glass sticky top-0 z-50 border-b border-black/5">
        <nav aria-label="对比页导航" className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link to="/" aria-label="返回 BBTalk 首页" className="flex items-center gap-2.5">
            <BrandMark className="w-9 h-9 shrink-0 drop-shadow-sm" gradientId="compare-nav-coral" />
            <span className="text-lg font-semibold tracking-tight">BBTalk</span>
          </Link>
          <div className="hidden sm:flex items-center gap-1.5 text-sm">
            <Link to="/" className="landing-nav-link">首页</Link>
            <Link to="/deploy" className="landing-nav-link">自托管指南</Link>
            <Link to="/compare" aria-current="page" className="landing-nav-link is-active">产品对比</Link>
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

      <main id="compare-main">
        <section className="grid-bg py-16 md:py-24 border-b" style={{ borderColor: 'var(--lp-border)' }}>
          <div className="max-w-4xl mx-auto px-6">
            <span className="landing-badge inline-flex items-center gap-2 text-xs font-medium px-3 py-1.5 rounded-full">
              防偷窥锁屏 · 官方四端 · MIT 开源自托管
            </span>
            <h1 className="mt-5 text-3xl sm:text-5xl font-bold tracking-tight leading-tight">
              BBTalk vs Flomo / Memos：<br />哪种碎碎念方案更适合你？
            </h1>
            <p className="mt-4 text-base md:text-lg leading-relaxed max-w-2xl" style={{ color: 'var(--lp-muted)' }}>
              如果你在寻找一款数据掌握在自己手里、开箱自带官方多端客户端、且在工位和公共场所真正敢随时打开写的「防偷窥私人碎碎念」，这份客观对比能帮你快速判断。
            </p>
          </div>
        </section>

        <section className="py-16">
          <div className="max-w-4xl mx-auto px-6 space-y-14">
            <div>
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-2xl md:text-3xl font-bold tracking-tight">核心维度客观对比</h2>
                <span className="text-xs sm:hidden shrink-0" style={{ color: 'var(--lp-faint)' }}>左右滑动查看 →</span>
              </div>
              <div
                tabIndex={0}
                role="region"
                aria-label="核心维度客观对比表"
                className="mt-6 overflow-x-auto rounded-2xl border"
                style={{ borderColor: 'var(--lp-border)' }}
              >
                <table className="landing-table w-full min-w-[680px] text-left text-sm border-collapse">
                  <thead>
                    <tr className="landing-section-alt border-b" style={{ borderColor: 'var(--lp-border)' }}>
                      <th className="p-4 font-semibold w-[148px] whitespace-nowrap">对比维度</th>
                      <th className="p-4 font-semibold min-w-[200px]">BBTalk</th>
                      <th className="p-4 font-semibold min-w-[165px]">闭源云端卡片笔记（如 Flomo）</th>
                      <th className="p-4 font-semibold min-w-[165px]">纯后端开源方案（如 Memos）</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="p-4 font-medium">工位防偷窥锁屏</td>
                      <td className="p-4">超时自动模糊历史内容 + <strong>锁定态无需解锁直接速记发布</strong>；移动端支持 Face ID / 生物识别</td>
                      <td className="p-4" style={{ color: 'var(--lp-muted)' }}>无锁定态盲打速记</td>
                      <td className="p-4" style={{ color: 'var(--lp-muted)' }}>无内置防偷窥锁屏</td>
                    </tr>
                    <tr>
                      <td className="p-4 font-medium">官方多端客户端</td>
                      <td className="p-4">官方统一维护 Web、iOS（App Store）、Windows（Microsoft Store）、Android（APK）</td>
                      <td className="p-4" style={{ color: 'var(--lp-muted)' }}>官方多端完善（部分高级功能需订阅）</td>
                      <td className="p-4" style={{ color: 'var(--lp-muted)' }}>以 Web 为主，手机/桌面多依赖第三方客户端</td>
                    </tr>
                    <tr>
                      <td className="p-4 font-medium">数据归属与开源协议</td>
                      <td className="p-4">MIT 开源，单容器 Docker 自托管，支持 SQLite / PostgreSQL / MySQL</td>
                      <td className="p-4" style={{ color: 'var(--lp-muted)' }}>闭源 SaaS，数据托管在服务商云端</td>
                      <td className="p-4" style={{ color: 'var(--lp-muted)' }}>开源自托管，部署轻快</td>
                    </tr>
                    <tr>
                      <td className="p-4 font-medium">附件与存储迁移</td>
                      <td className="p-4">本地存储 ↔ S3 兼容存储<strong>在线迁移</strong>，单附件失败独立重试</td>
                      <td className="p-4" style={{ color: 'var(--lp-muted)' }}>受账号云空间配额限制</td>
                      <td className="p-4" style={{ color: 'var(--lp-muted)' }}>支持本地或 S3 存储</td>
                    </tr>
                    <tr>
                      <td className="p-4 font-medium">完整备份与校验</td>
                      <td className="p-4">导出 JSON 或含全部附件的完整 ZIP，支持导入前校验与运行状态自检</td>
                      <td className="p-4" style={{ color: 'var(--lp-muted)' }}>导出格式相对受限</td>
                      <td className="p-4" style={{ color: 'var(--lp-muted)' }}>支持数据库文件备份</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-black/5">
              <span className="landing-eyebrow text-xs font-semibold uppercase tracking-widest">KILLER FEATURE</span>
              <h2 className="mt-2 text-2xl font-bold tracking-tight">为什么「防偷窥锁屏 + 锁定态直接速记」如此重要？</h2>
              <p className="mt-3 text-sm md:text-base leading-relaxed" style={{ color: 'var(--lp-muted)' }}>
                绝大多数私人碎碎念（吐槽、情绪、未成形的想法、账号备忘）都是在<strong>工位、地铁、咖啡馆</strong>等半公共环境里冒出来的。
                普通笔记软件一旦打开，整屏历史记录立刻暴露；而传统密码锁屏虽然挡住了屏幕，却让你每次记一句话都得先解锁、再锁屏，极易打断灵感。
              </p>
              <ul className="mt-5 space-y-2.5 text-sm leading-relaxed" style={{ color: 'var(--lp-ink-secondary)' }}>
                <li>• <strong>离开自动模糊</strong>：1–60 分钟自定义超时（默认 5 分钟），刷新页面后防窥锁定状态依然保持，绝不会一刷新就“露底”。</li>
                <li>• <strong>锁定态直接发布</strong>：在模糊遮挡全部历史记录的同时，保留安全输入框，随手打字回车即可发布到时间线，全程不暴露过往内容。</li>
                <li>• <strong>多端隐私协同</strong>：iOS / Android 支持 Face ID 或指纹解锁；Windows 桌面端支持全局快捷键呼出独立轻窗口，记完即收。</li>
              </ul>
            </div>

            <div>
              <h2 className="text-2xl font-bold tracking-tight">坦诚说明：当前能力边界与常见疑问</h2>
              <div className="mt-5 grid md:grid-cols-2 gap-4 text-sm leading-relaxed">
                <div className="bg-white rounded-2xl p-5 border border-black/5">
                  <h3 className="font-semibold text-base">当前暂不支持的能力</h3>
                  <p className="mt-2" style={{ color: 'var(--lp-muted)' }}>
                    macOS 暂未发布独立桌面安装包（建议直接使用正式 Web 版）；Web 端支持音频附件上传播放，但内置录音与离线读取/待提交队列仅在原生 iOS / Android 端提供；未发布草稿保存在当前设备不自动跨端同步。
                  </p>
                </div>
                <div className="bg-white rounded-2xl p-5 border border-black/5">
                  <h3 className="font-semibold text-base">BBTalk（bbtalk.space）与历史 BBtalkJS 的区别</h3>
                  <p className="mt-2" style={{ color: 'var(--lp-muted)' }}>
                    本站 BBTalk（<code>cone387/BBTalk</code>）是一款独立开发的开源全端自托管个人微博应用，不依赖 LeanCloud，无需寄生在博客主题里，与早期静态博客评论插件（BBtalkJS）没有任何代码或项目关联。
                  </p>
                </div>
              </div>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link to="/deploy" className="landing-cta-primary inline-flex items-center px-5 py-3 rounded-2xl text-sm font-medium transition">
                  一行 Docker 自托管部署 →
                </Link>
                <Link to="/" className="landing-cta-secondary inline-flex items-center px-5 py-3 rounded-2xl text-sm font-medium transition">
                  返回首页观看 21 秒实机演示
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="py-12 border-t" style={{ borderColor: 'var(--lp-border)' }}>
        <div className="max-w-5xl mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
            <BrandMark className="w-7 h-7 shrink-0" gradientId="compare-footer-coral" />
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
            <Link to="/" className="landing-footer-link">首页</Link>
            <Link to="/deploy" className="landing-footer-link">自托管指南</Link>
            <Link to="/en" className="landing-footer-link">English</Link>
            <a href="https://github.com/cone387/BBTalk" target="_blank" rel="noopener noreferrer" className="landing-footer-link">GitHub</a>
            <a href="/privacy-policy/" className="landing-footer-link">隐私政策</a>
            <a href="/support/" className="landing-footer-link">支持与反馈</a>
          </div>
        </div>
      </footer>
    </div>
  )
}
