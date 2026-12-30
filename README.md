# BBTalk — 你的私人碎碎念

<p align="center">
  <strong>开源、私密、可自托管的个人微博与碎碎念应用（Self-hosted private microblog &amp; notes）</strong><br />
  官方全端同步（Web / Windows / iOS / Android） · 防偷窥锁屏与锁定态速记 · 一行 Docker 部署
</p>

<p align="center">
  <strong>简体中文</strong> | <a href="docs/README.en.md">English</a> ·
  <a href="https://bbtalk.space">官方网站</a> ·
  <a href="https://bbtalk.space/about">产品介绍</a> ·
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

## 📸 多端界面预览

| Web 完整记录空间 | Windows 桌面快捷记录 | iOS 原生客户端 |
| :---: | :---: | :---: |
| <img src="frontend/src/assets/product/workspace.png" alt="BBTalk Web 界面" width="420" /> | <img src="frontend/src/assets/product/desktop-compose.png" alt="BBTalk Windows 桌面快捷记录" width="320" /> | <img src="frontend/src/assets/product/ios-home.png" alt="BBTalk iOS 原生界面" width="170" /> |

### 防偷窥锁屏与锁定态速记演示（5 秒 GIF）

<p align="center">
  <img src="frontend/src/assets/product/promo-privacy-lock.gif" alt="BBTalk 防偷窥锁屏与锁定态快速记录演示" width="720" />
</p>

> 截取自 [21 秒实机宣传片](https://bbtalk.space/about#demo)（倒计时锁定 → Face ID / 密码解锁界面 → 锁定态直接快速记录 → 防窥设置）。如需重新生成该 GIF 与 9:16 竖屏封装视频，见 [`scripts/build-promo-derivatives.py`](scripts/build-promo-derivatives.py)。

## 💡 为什么选择 BBTalk？

| 维度 | BBTalk | 闭源云端卡片笔记（如 Flomo） | 纯后端开源方案（如 Memos） |
| --- | --- | --- | --- |
| **开源与数据归属** | ✅ MIT 开源，单容器自托管，SQLite / PG / MySQL | ❌ 闭源 SaaS，数据在云端 | ✅ 开源自托管 |
| **官方多端客户端** | ✅ 官方维护 Web / Windows（MS Store）/ Android / iOS | ✅ 官方多端（部分功能需会员） | ⚠️ 主要依赖第三方客户端 |
| **工位防偷窥锁屏** | ✅ 自动模糊 + **锁定态无需解锁直接速记发布** | ❌ 无 | ❌ 无 |
| **附件存储与迁移** | ✅ 本地存储 ↔ S3 兼容存储在线迁移，失败单附件重试 | ⚠️ 受云端空间限制 | ✅ 支持本地 / S3 |
| **完整备份与恢复** | ✅ JSON / 含附件完整 ZIP 导出校验与恢复 + 运行状态自检 | ⚠️ 导出格式受限 | ✅ 支持数据库备份 |

## Web 入口与端归属

正式 Web 由 `frontend/` 独立维护、构建和部署，包含产品介绍与记录应用。`mobile/` 负责 iOS / Android；Expo Web 只是开发预览附加产物，不用于生产。

- 产品介绍：[bbtalk.space/about](https://bbtalk.space/about)，无需登录，也不依赖认证服务响应。
- 官网首页：[bbtalk.space](https://bbtalk.space/)，未登录显示介绍，已登录保留记录首页。
- 应用入口：[bbtalk.space/app](https://bbtalk.space/app)，未登录进入登录页，已登录进入记录。
- 登录页与设置页均提供“产品介绍”入口。自托管部署使用相同路径。

介绍页源码为 `frontend/src/pages/LandingPage.tsx`，样式随正式 Web 打包；不加载 Expo 或 Tailwind CDN。
介绍页沿用原有渐变首屏、手机外框和功能卡片样式，内部使用当前 iOS 原生界面截图，并补充正式 Web 与桌面快捷记录的实际截图、说明和大图入口。素材均使用隔离示例数据，来源见 `frontend/src/assets/product/README.md`。功能说明、各端获取方式，以及草稿同步、录音、离线、备份和自托管说明在原有分区内更新。
更新介绍页默认只维护内容与入口，保留现有视觉风格和布局；只有用户明确要求重新设计时才进行视觉改版。

## ✨ 特性

- 📝 支持 Markdown 格式的内容编辑
- 📎 文件上传和附件管理（原生本地存储 / S3 兼容存储）
- 🏷️ 标签系统和分类管理
- 🔐 用户认证和权限控制（默认关闭自助注册、支持接口限流）
- 📱 响应式 Web + iOS/Android 原生客户端 + Windows 桌面快捷记录（已上架 Microsoft Store）
- 🔒 防窥模式（长时间不活动自动模糊内容，锁定态仍可直接速记发布）
- 📖 [个人文案欢迎页](docs/personal-welcome.md)（Web：自己的文案池、随机轮换、预览与开关）
- 🐳 Docker 容器化部署（一条命令即可启动）
- 📦 数据导入导出（JSON / 含附件完整 ZIP，支持跨服务器迁移）
- 🔄 存储迁移（本地存储 ↔ S3 之间自由迁移附件）
- 🎨 现代化的响应式界面（浅色 / 深色 / 跟随系统多主题）
- 🧩 支持 wujie 微前端嵌入

## 🚀 快速开始

### 方式一：单容器部署（推荐）

一条命令即可启动，无需任何配置文件：

```bash
docker run -d --name bbtalk -p 4010:4010 -v bbtalk_data:/app/data ghcr.io/cone387/bbtalk:latest
```

启动后访问 http://localhost:4010 ，管理员用户名默认为 `admin`，初始密码见下方说明。

在仓库目录通过根 `.env` 自定义配置（包括端口与宿主机数据目录）：

```bash
cp .env.example .env
# 编辑 .env 后部署预构建镜像
bash deploy.sh pull
```

### 方式二：Docker Compose 部署

```bash
git clone https://github.com/cone387/BBTalk.git
cd BBTalk
docker compose up -d
```

同样无需 `.env` 文件即可启动。如需自定义配置，可 `cp .env.example .env` 后编辑。

### 方式三：本地开发

```bash
# 1. 克隆仓库
git clone https://github.com/cone387/BBTalk.git
cd BBTalk

# 2. 启动后端服务
cp .env.example .env
bash start_backend.sh

# 3. 启动前端服务（新终端）
cd frontend
npm install
npm run dev
```

## 🔧 配置说明

前后端、本地开发与部署统一使用**根目录 `.env`**。完整配置项只维护在根 [`.env.example`](.env.example)，复制后编辑即可；不再使用 `frontend/.env` 或 `backend/.env`。

后端所有启动入口自动加载根配置；Vite 从根目录读取。预构建镜像也支持前端公开配置，修改后重新创建容器并刷新页面即可生效，不需要为站点名称、API 地址等重新编译前端。详见[统一配置说明](docs/configuration.md)。

```bash
# 后端配置
SECRET_KEY=
DEBUG=false
ALLOWED_HOSTS=*

# 数据库配置（支持 SQLite、PostgreSQL、MySQL）
# 不配置时使用当前运行环境的默认 SQLite 路径
# DATABASE_URL=sqlite:////app/data/db/db.sqlite3
# DATABASE_URL=postgresql://user:pass@host:5432/bbtalk

# 系统管理员账号（首次启动时创建，登录统一使用邮箱）
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=
CREATE_DEMO_USER=false

# 无 SMTP 自托管默认纯邮箱+密码模式；公网托管请配置 SMTP 并设为 true 开启邮箱验证码闭环
# EMAIL_VERIFICATION_REQUIRED=true
```

### 前端配置（同一份根目录 .env）

```bash
# API 基础地址（留空使用相对路径）
VITE_API_BASE_URL=

# 防窥模式配置
VITE_PRIVACY_TIMEOUT_MINUTES=5
VITE_SHOW_PRIVACY_COUNTDOWN=true

# 站点信息
VITE_SITE_NAME=BBTalk
VITE_SITE_COPYRIGHT=© 2024 BBTalk
```

## 📦 Docker 镜像

项目提供多种 Docker 镜像，支持 `linux/amd64` 和 `linux/arm64` 架构：

- **单容器镜像**（推荐）: `ghcr.io/cone387/bbtalk:latest`
  - 包含前端、后端、Nginx，开箱即用（过渡期同步推送旧镜像标签 `ghcr.io/cone387/chewy-bbtalk:latest`）
- **后端镜像**: `ghcr.io/cone387/bbtalk-backend:latest`
- **前端镜像**: `ghcr.io/cone387/bbtalk-frontend:latest`

## 🌐 访问地址

服务启动后，可通过以下地址访问：

- **主页**: http://localhost:4010
- **API 文档**: http://localhost:4010/docs
- **管理后台**: http://localhost:4010/admin/

## 🔐 默认账号

首次启动时会自动创建管理员账号（系统统一使用**邮箱登录**，不再开放用户名登录）：

- **邮箱**: `ADMIN_EMAIL`（默认 `admin@example.com`）
- **密码**: 使用 `ADMIN_PASSWORD`，留空时随机生成并保存到 `/app/data/credentials/initial-admin.json`，不会写入启动日志。

首次登录后修改初始密码并移除凭据文件。升级不会覆盖已有账号密码。

容器管理员可执行 `docker exec bbtalk cat /app/data/credentials/initial-admin.json` 获取初始凭据。Compose 容器名为 `bbtalk-backend`。本地运行（包括根目录启动脚本）的初始凭据默认保存在 `backend/var/data/credentials/`；旧本地数据按[后端升级说明](backend/README.md#已有实例升级)迁移。可通过根目录 `.env` 的 `DATA_DIR` 指定数据目录。

也可通过环境变量提供 `ADMIN_EMAIL` 和 `ADMIN_PASSWORD`。仅明确设置 `CREATE_DEMO_USER=true` 时才会新建固定凭据的演示账号；现有演示账号不会自动删除。

### Demo 账号与示例数据

在根目录 `.env` 设置 `CREATE_DEMO_USER=true`。本地执行以下命令，或重建 Docker 容器（启动时自动执行初始化）：

```bash
cd backend
uv run python -m cli init
```

随后使用 **`demo@example.com` / `demo123`** 登录。首次创建时带有 **240 条记录、19 个标签、320 条评论、18 个真实附件**，覆盖三页列表、跨年时间分布、公开与私密记录、置顶、复杂 Markdown、多图、视频、音频和文档下载。演示账号是普通账号，可用于发布、编辑、搜索和评论测试。

重复初始化不会重置已有 demo 密码或覆盖、重复添加数据；关闭开关也不会禁用或删除已创建的账号。此开关只控制初始化，演示账号邮箱和初始密码目前固定。

已有 demo 账号需要补充新版场景时，在 `backend/` 执行 `uv run python -m cli seed-demo`。该命令保留手工数据及已修改的样例，仅补缺少的预置场景（包括你删除过的样例）。详见[演示场景清单](docs/demo-data.md)。

## 🌐 Web 客户端

`frontend/` 提供普通浏览器访问和响应式布局，不再提供 PWA 安装、Service Worker 离线缓存或离线可用承诺。

从旧版本升级时，保留的 `/sw.js` 仅用于让历史 Service Worker 清理自身缓存并注销；不会强制刷新正在编辑的页面。曾安装到主屏幕的快捷方式可由用户自行移除。自定义反向代理也必须允许该文件返回 JavaScript，并设置 `Cache-Control: no-cache, no-store, must-revalidate`。

原生端离线读取由 `mobile/` 的账号隔离缓存提供。

## 🔒 防窥模式

登录状态下，长时间不活动后，BBTalk 内容会自动模糊显示以保护隐私：

**特性**
- ⏱️ 可配置超时时长（默认 5 分钟）
- 🔄 刷新页面后防窥状态保持
- ⌨️ 防窥状态下输入框依然可以正常发布
- 🖱️ 任意鼠标或键盘活动自动解锁

**配置方式**

编辑根目录 `.env`，重启后端（容器部署时重建容器）后刷新页面：

```bash
# 防窥模式超时时长（分钟），支持范围：1-60
VITE_PRIVACY_TIMEOUT_MINUTES=5
```

## 🧩 微前端集成

作为 wujie 子应用嵌入主应用时：

```typescript
import { startApp } from 'wujie';

// 注入认证桥接
window.__AUTH_BRIDGE__ = {
  getToken: () => localStorage.getItem('token'),
  getUserInfo: async () => ({ id: '123', name: 'User' })
};

// 加载子应用
startApp({
  name: 'bbtalk',
  url: 'http://localhost:4010',
  el: '#subapp-container'
});
```

## 🛠️ 开发

目录与临时文件管理遵循 [AGENTS.md](AGENTS.md)。临时脚本、日志、截图统一放在
`.tmp/<任务名>/`，任务结束后清理；根目录不得散落临时文件或工具缓存。
开始和结束任务时运行 `node scripts/check-root-layout.mjs`，CI 也会检查根目录允许列表。
独立宣传动画位于 [docs/demos/bbtalk-intro/index.html](docs/demos/bbtalk-intro/index.html)。

### 技术栈

**前端**
- React 18 + TypeScript
- Vite 构建工具
- Redux Toolkit 状态管理
- Tailwind CSS 样式

**后端**
- FastAPI + Uvicorn、Pydantic、SQLAlchemy 2 + Alembic、SQLAdmin
- SQLite（默认）/ PostgreSQL / MySQL
- 原生本地 / S3 附件管理（boto3）
- JWT 认证

**部署**
- Docker + Nginx
- GitHub Actions 自动构建

宿主机定时备份（systemd timer / cron）见 [docs/docker-autostart.md](docs/docker-autostart.md)。

### Web 与原生端分工

- Web 以桌面浏览器为主设计，设置与子页保留桌面导航和布局；窗口收窄时允许切换为紧凑布局，不能用手机界面反向决定桌面设计。
- 实际线上 Web 部署始终使用 `frontend/`（React + Vite），Docker/Nginx 构建链路不切换到 Expo Web。
- `mobile/` 负责 iOS/Android 原生应用；其中 Expo Web 仅用于开发验证，不作为生产部署目标。

### 环境要求

- Node.js >= 18
- Python >= 3.13
- uv 包管理器（后端）

### 项目结构

```
BBTalk/
├── frontend/                # React 前端应用
│   ├── src/
│   │   ├── components/      # 组件
│   │   ├── pages/           # 页面
│   │   ├── services/        # API 服务
│   │   ├── store/           # Redux 状态管理
│   │   └── types/           # TypeScript 类型
│   └── Dockerfile
├── backend/                 # FastAPI 后端 API
│   ├── main.py              # FastAPI 启动入口
│   ├── api/                 # 接口和 HTTP 适配
│   ├── services/            # 业务逻辑
│   ├── models/              # 数据库模型
│   ├── schemas/             # 请求、查询和响应数据模型
│   ├── database/            # 数据库连接和 Alembic 迁移
│   ├── core/                # 配置和公共能力
│   ├── storage/             # 本地 / S3 存储
│   ├── backups/             # 备份和恢复
│   ├── admin/               # 管理后台
│   ├── cli/                 # 管理命令
│   ├── tests/               # 单元测试、集成测试和数据夹具
│   ├── tools/               # 浏览器测试后端、性能基准
│   ├── var/                 # 本地运行数据（不提交）
│   └── Dockerfile
├── data/                    # 数据存储目录
├── .github/workflows/       # GitHub Actions
├── Dockerfile              # 单容器部署
├── docker-compose.yml      # 多容器部署
├── start_backend.sh        # 本地开发脚本
└── deploy.sh              # 单容器部署脚本
```

### 本地开发环境

1. **后端开发**:
   ```bash
   cd backend
   uv sync  # 安装依赖
   uv run python -m cli migrate  # 数据库迁移
   uv run python -m cli init  # 初始化管理员
   uv run dev  # FastAPI + Uvicorn，默认 0.0.0.0:8020
   ```

2. **前端开发**:
   ```bash
   cd frontend
   npm install
   npm run dev  # 开发服务器：http://localhost:5173
   ```

### Web 浏览器回归

在 `frontend/` 运行 `npm run test:e2e`，会自动启动使用临时数据库的 FastAPI 和 Web，覆盖桌面及小屏的登录、记录编辑、搜索与删除撤销。安装与报告说明见 [frontend/e2e/README.md](frontend/e2e/README.md)。

## 📋 API 端点

| 方法 | 端点 | 说明 |
|------|------|------|
| GET | `/api/v1/bbtalk` | 获取碎碎念列表 |
| POST | `/api/v1/bbtalk` | 创建碎碎念 |
| GET | `/api/v1/bbtalk/{uid}` | 获取单条详情 |
| PATCH | `/api/v1/bbtalk/{uid}` | 局部更新碎碎念 |
| PUT | `/api/v1/bbtalk/{uid}` | 替换碎碎念 |
| DELETE | `/api/v1/bbtalk/{uid}` | 删除碎碎念 |
| GET | `/api/v1/bbtalk/tags` | 获取标签列表 |
| POST | `/api/v1/bbtalk/tags` | 创建标签 |
| POST | `/api/v1/attachments/files` | 上传附件 |
| GET | `/api/v1/attachments/files` | 获取附件列表 |
| POST | `/api/v1/bbtalk/settings/storage` | 创建存储配置 |
| DELETE | `/api/v1/bbtalk/settings/storage/{pk}` | 删除存储配置 |
| GET | `/api/v1/bbtalk/data/export` | 导出用户数据 (JSON/ZIP) |
| POST | `/api/v1/bbtalk/data/import` | 导入用户数据 |
| POST | `/api/v1/bbtalk/data/validate` | 验证导入文件 |
| POST | `/api/v1/bbtalk/storage/migration/preview` | 预览存储迁移 |
| POST | `/api/v1/bbtalk/storage/migration/execute` | 执行存储迁移 |

API 3.0.0 只接受上表无尾斜杠路径、数组标签和规范查询参数；三端须同步升级并重新登录。分页统一为 `items/total/page/page_size/has_more`。参数格式与升级影响见 [FastAPI 接口契约](docs/fastapi-contract.md) 和[本次整改报告](docs/native-contract-cleanup.md)。

## 🚀 自动化部署

项目使用 GitHub Actions 自动构建和发布 Docker 镜像：

- **推送到 master 分支**: 自动构建并推送 `latest` 标签
- **创建 Release**: 自动构建并推送版本标签，创建 GitHub Release

### 创建发布版本

```bash
# 创建并推送标签
git tag v1.0.0
git push origin v1.0.0

# GitHub Actions 会自动：
# 1. 构建多架构 Docker 镜像
# 2. 推送到 GitHub Container Registry
# 3. 创建 GitHub Release
# 4. 生成部署文档
```

## 📝 更新日志

查看 [Releases](https://github.com/cone387/BBTalk/releases) 页面获取详细的更新日志。

## 🤝 贡献

欢迎提交 Issue 和 Pull Request！

1. Fork 项目
2. 创建功能分支 (`git checkout -b feature/AmazingFeature`)
3. 提交更改 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 打开 Pull Request

## 📄 许可证

MIT License - 查看 [LICENSE](LICENSE) 文件了解详情

## 🙏 致谢

- [FastAPI](https://fastapi.tiangolo.com/) - HTTP/API 框架
- [SQLAlchemy](https://www.sqlalchemy.org/) - 数据访问
- [Alembic](https://alembic.sqlalchemy.org/) - 数据库迁移
- [SQLAdmin](https://aminalaee.github.io/sqladmin/) - 管理后台
- [React](https://reactjs.org/) - 前端框架
- [chewy-attachment](https://github.com/cone387/ChewyAttachment) - 早期版本附件实现，当前已由原生存储模块替代
- 所有贡献者和开源项目的支持！

自动部署使用 CI 构建的固定镜像 digest，不在服务器重复构建。拉取、启动检查与失败恢复方式见 [镜像部署说明](docs/image-deployment.md)。


### 注册与认证请求限制

自助注册默认关闭，包括升级后未配置此项的实例；已有账号仍可登录。
需要开放注册时，在根目录 `.env` 设置 `REGISTRATION_ENABLED=true` 并重启服务。
Web 登录页读取服务端策略，关闭时展示管理员联系提示；策略读取失败可重试，不阻止已有账号登录。

`AUTH_LOGIN_RATE=30/minute`、`AUTH_REGISTRATION_RATE=5/minute`、`AUTH_REFRESH_RATE=120/minute`
分别控制登录（JWT 与 Cookie 登录接口共享额度）、注册和令牌刷新请求；成功与失败请求均计数。
达到限制返回 HTTP 429、中文原因、`Retry-After` 秒数和 `retry_after` 字段。
设置某项为空可关闭该项限制，修改后需重启服务。

默认使用进程内限流器，按直接连接 IP 计数；多个 worker 的额度独立，重启会重置，
不是全局严格配额。应用不信任客户端提供的 `X-Forwarded-For`，反向代理后的访问可能共享代理 IP 额度。
部署时按并发和用户规模调整额度；需要跨 worker 或真实来源 IP 的统一限制时，
在可信入口代理配置对应限流，或另行配置共享缓存及可信代理策略。


### 运行状态

登录后打开「设置 → 运行状态」，手动重新检查服务连接、当前账号存储和最近备份。
普通账号只能查看自己的备份汇总和当前存储检查；管理员另可查看数据库查询结果及附件目录所在磁盘的剩余空间。
接口 `/api/v1/bbtalk/settings/status` 要求登录且不缓存，不返回凭据、内部路径或其他账号数据。

本地存储以临时文件验证读写并清理；S3 使用限时只读列表请求验证连接和列表权限，
不代表上传权限或全部历史附件均可用。存储检查针对当前上传配置，历史附件可能位于其他配置。
备份状态读取现有账号备份记录；最近执行失败时仍展示之前可用备份，便于恢复。
状态页不会自动创建备份；在「数据管理」中创建、下载或恢复。
单项检查失败不隐藏其他结果，网络失败保留上次结果并明确标记，可点击「重新检查」。

本轮实现与自动验收范围见 [多端与部署体验验收记录](docs/multi-client-readiness-validation.md)。

Web 页面与共享组件遵循 [Web 控件规范](docs/web-controls.md)，包含图标、输入框、错误状态、操作范围及明确允许的布局变体。
