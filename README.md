# BBTalk — 你的私人碎碎念

<p align="center">
  <strong>主打「防偷窥锁屏 + 锁定态速记」的开源自托管个人微博与多端碎碎念应用</strong><br />
  官方全端同步（Web / iOS App Store / Windows Microsoft Store / Android） · 一行 Docker 部署 · 本地与 S3 在线迁移
</p>

<p align="center">
  <strong>简体中文</strong> | <a href="docs/README.en.md">English</a> ·
  <a href="https://bbtalk.space">官方网站</a> ·
  <a href="https://bbtalk.space/deploy">部署指南</a> ·
  <a href="https://bbtalk.space/compare">对比 Flomo / Memos</a> ·
  <a href="https://apps.apple.com/app/id6762428762">App Store</a> ·
  <a href="https://apps.microsoft.com/detail/9P3PX3SNG1LF">Microsoft Store</a> ·
  <a href="https://github.com/cone387/BBTalk/releases">Releases 下载</a>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT License" /></a>
  <a href="https://apps.apple.com/app/id6762428762"><img src="https://img.shields.io/badge/iOS-App%20Store-000000.svg" alt="App Store" /></a>
  <a href="https://apps.microsoft.com/detail/9P3PX3SNG1LF"><img src="https://img.shields.io/badge/Windows-Microsoft%20Store-0078D6.svg" alt="Microsoft Store" /></a>
  <a href="https://github.com/cone387/BBTalk/releases/tag/android-stable"><img src="https://img.shields.io/badge/Android-APK-3DDC84.svg" alt="Android APK" /></a>
  <a href="https://github.com/cone387/BBTalk/pkgs/container/bbtalk"><img src="https://img.shields.io/badge/Docker-ghcr.io-2496ED.svg" alt="Docker Image" /></a>
</p>

## 🔒 为什么最强调「防偷窥」？

在办公室工位、地铁或咖啡馆里记私人碎碎念（想法、情绪、吐槽、备忘），最尴尬的不是没工具，而是**打开页面就满屏曝光历史记录**；而传统密码锁每次记一句话都要先解锁，极易打断灵感。

BBTalk 专门为此设计了 **防偷窥锁屏 + 锁定态直接速记**：

- **离开自动模糊**：长时间无操作自动模糊全屏历史内容（支持 `1–60` 分钟自定义，默认 5 分钟），**刷新页面后防窥锁定状态依然保持**，绝不“一刷新就露底”。
- **锁定态直接速记发布**：屏幕模糊锁定期间，顶部输入框依然可以直接打字并发布新碎碎念，**无需解锁暴露过往记录**。
- **多端隐私协同**：iOS / Android 原生端支持 **Face ID / 生物识别解锁**；Windows 桌面端支持全局快捷键呼出轻量独立窗口，记完即收；私密记录与附件均受服务端权限校验保护。

## 📸 多端界面预览

| Web 完整记录空间 | Windows 桌面快捷记录 | iOS 原生客户端 |
| :---: | :---: | :---: |
| <img src="frontend/src/assets/product/workspace.png" alt="BBTalk Web 界面" width="420" /> | <img src="frontend/src/assets/product/desktop-compose.png" alt="BBTalk Windows 桌面快捷记录" width="320" /> | <img src="frontend/src/assets/product/ios-home.png" alt="BBTalk iOS 原生界面" width="170" /> |

### 防偷窥锁屏与锁定态速记演示（5 秒 GIF）

<p align="center">
  <img src="frontend/src/assets/product/promo-privacy-lock.gif" alt="BBTalk 防偷窥锁屏与锁定态快速记录演示" width="720" />
</p>

> 截取自 [21 秒实机宣传片](https://bbtalk.space/#demo)（倒计时锁定 → Face ID / 密码解锁界面 → 锁定态直接快速记录 → 防窥设置）。如需重新生成该 GIF 与 9:16 竖屏封装视频，见 [`scripts/build-promo-derivatives.py`](scripts/build-promo-derivatives.py)。

## 💡 为什么选择 BBTalk？

| 维度 | BBTalk | 闭源云端卡片笔记（如 Flomo） | 纯后端开源方案（如 Memos） |
| --- | --- | --- | --- |
| **工位防偷窥锁屏** | ✅ 超时自动模糊 + **锁定态无需解锁直接速记发布** | ❌ 无 | ❌ 无 |
| **官方多端客户端** | ✅ 官方维护 Web / iOS（App Store）/ Windows（MS Store）/ Android | ✅ 官方多端（部分高级能力需订阅） | ⚠️ 主要依赖第三方客户端 |
| **开源与数据归属** | ✅ MIT 开源，单容器自托管，SQLite / PG / MySQL | ❌ 闭源 SaaS，数据在云端 | ✅ 开源自托管 |
| **附件存储与迁移** | ✅ 本地存储 ↔ S3 兼容存储**在线迁移**，失败单附件独立重试 | ⚠️ 受云空间配额限制 | ✅ 支持本地 / S3 |
| **完整备份与恢复** | ✅ JSON / 含全部附件完整 ZIP 导出校验恢复 + 运行状态自检 | ⚠️ 导出格式受限 | ✅ 支持数据库备份 |

## 📱 官方全端与核心功能

- **Web 正式版**：桌面优先兼顾小屏响应式，支持原生 Markdown、图片/视频/音频/文件附件（单附件失败重试）、`#标签` 自定义颜色与拖拽排序、置顶、评论补充、日历回顾热力图、搜索高亮、误删撤销、个人文案欢迎页与深浅多主题。
- **iOS 原生端**（[App Store 免费下载](https://apps.apple.com/app/id6762428762)，支持中国大陆/港澳台/日/新/马区）：Face ID 解锁、锁屏/桌面小组件、系统分享扩展（Share Extension）、录音入口、离线读取缓存与待提交队列。
- **Windows 桌面端**（[Microsoft Store](https://apps.microsoft.com/detail/9P3PX3SNG1LF) / [直装包](https://github.com/cone387/BBTalk/releases/tag/desktop-stable)）：系统托盘、全局快捷键随手速记、截图与拖拽附件、自动检查更新。
- **Android 原生端**（[GitHub Releases APK](https://github.com/cone387/BBTalk/releases/tag/android-stable)）：生物识别解锁、录音、离线读取缓存与待提交队列、日历回顾。
- **数据自主与安全默认**：自助注册默认关闭（个人实例开箱即私密），自带登录/注册限流，初始随机管理员密码写入凭据文件不打日志，支持本地 ↔ S3 在线迁移与 JSON / 含附件完整 ZIP 备份恢复。

> **透明边界说明**：macOS 暂未发布独立桌面安装包（建议先使用 Web 版）；Web 端支持音频附件上传和播放，内置录音与离线缓存队列由原生移动端提供；未发布草稿保存在当前设备本地，不自动跨端同步。

## 🐳 快速自托管部署

### 方式一：一行 Docker 单容器启动（推荐）

包含前端、后端与 Nginx，默认零配置 SQLite，无需编写任何配置文件：

```bash
docker run -d \
  --name bbtalk \
  --restart unless-stopped \
  -p 4010:4010 \
  -v bbtalk_data:/app/data \
  ghcr.io/cone387/bbtalk:latest
```

启动后访问 `http://localhost:4010`。首次启动会自动生成管理员账号（默认邮箱 `admin@example.com`），执行以下命令查看初始随机密码（登录后请尽快修改并删除该凭据文件）：

```bash
docker exec bbtalk cat /app/data/credentials/initial-admin.json
```

### 方式二：Docker Compose 部署

```bash
git clone https://github.com/cone387/BBTalk.git
cd BBTalk
cp .env.example .env   # 可选：自定义端口、数据库、防偷窥时长等
docker compose up -d
```

### 常用配置速览（根目录 `.env`）

| 环境变量 | 说明 | 默认值 |
| --- | --- | --- |
| `VITE_PRIVACY_TIMEOUT_MINUTES` | 防偷窥锁屏自动模糊超时（1–60 分钟） | `5` |
| `REGISTRATION_ENABLED` | 是否开放自助注册（个人私用建议关闭） | `false` |
| `DATABASE_URL` | 数据库连接（留空自动用 SQLite，支持 PostgreSQL / MySQL） | 内置 SQLite |
| `CREATE_DEMO_USER` | 设为 `true` 自动生成演示账号（`demo@example.com` / `demo123`，含 240 条示例数据） | `false` |

完整部署与升级步骤可阅读在线 [部署指南（bbtalk.space/deploy）](https://bbtalk.space/deploy)。

## 📚 进阶文档与开发参与

为了保持首页简洁，所有配置明细、部署运维、接口契约与本地开发文档均独立维护在文档目录中：

- **部署与配置**：[全部 `.env` 配置说明](docs/configuration.md) · [镜像部署与数据升级](docs/image-deployment.md) · [宿主机定时备份](docs/docker-autostart.md) · [演示数据说明](docs/demo-data.md)
- **开发与接口**：[后端运行与维护](backend/README.md) · [FastAPI 接口契约](docs/fastapi-contract.md) · [项目协作与目录规范](AGENTS.md)
- **更新日志与反馈**：[GitHub Releases](https://github.com/cone387/BBTalk/releases) · [功能路线图](ROADMAP.md) · [提交 Issue / 建议](https://github.com/cone387/BBTalk/issues)

## 📄 开源协议

基于 [MIT License](LICENSE) 开源。欢迎提交 Issue、建议与 Pull Request！
