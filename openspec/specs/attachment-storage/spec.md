# 附件存储（attachment-storage）

> 描述附件的上传、访问，以及本地存储与 S3 兼容存储之间的切换、迁移能力。

## Purpose

附件是 BBTalk 的重要载体（图片、音频、视频、文件）。系统通过原生 `storage/` 模块、SQLAlchemy 附件模型与 boto3，允许用户在本地存储与 S3 兼容存储之间运行时切换，并支持已存在附件的批量迁移。以下存储配置路径相对于 `/api/v1/bbtalk`；只接受无尾斜杠规范路径，旧操作别名已移除。
## Requirements
### Requirement: 附件上传
系统 SHALL 提供 `POST /api/v1/attachments/files` 上传接口，接受 multipart/form-data，返回附件 ID、原文件名、大小、MIME 类型、权限及预览/下载 URL。客户端 SHALL 将响应转换为界面使用的附件结构。

#### Scenario: 上传图片
- **WHEN** 客户端 POST 一个 image/jpeg 文件
- **THEN** 系统保存到当前激活的存储后端，返回包含 `id`、`original_name`、`size`、`mime_type`、`preview_url`、`download_url` 的元信息

#### Scenario: 上传时无激活存储
- **WHEN** 用户从未配置 S3，且默认本地存储可用
- **THEN** 使用本地存储

### Requirement: 多 S3 配置共存
系统 SHALL 允许每个用户保存多个 `StorageConfig` 配置，但在保存、修改、测试连接与读写访问前 SHALL 校验 `s3_endpoint_url` 以阻断 SSRF：默认仅允许 `https://` 且拒绝解析到回环、私网、链路本地、保留段或云元数据 IP 的地址；局域网自托管场景仅在显式配置 `S3_ALLOW_PRIVATE_ENDPOINTS=true` / `S3_ALLOW_HTTP_ENDPOINT=true` 时放行。

#### Scenario: 拒绝内网或元数据 S3 Endpoint
- **WHEN** `S3_ALLOW_PRIVATE_ENDPOINTS=false`（默认），用户提交 `s3_endpoint_url` 为 `http://169.254.169.254`、`http://127.0.0.1:9000` 或解析到私网 IP 的域名
- **THEN** 创建、编辑与测试连接接口均返回 400，不发起出站 S3 请求

#### Scenario: 自托管局域网 MinIO 显式放行
- **WHEN** 管理员在 `.env` 显式配置 `S3_ALLOW_PRIVATE_ENDPOINTS=true` 与 `S3_ALLOW_HTTP_ENDPOINT=true`
- **THEN** 用户可正常配置并测试局域网 HTTP MinIO 地址

### Requirement: 配置激活
系统 SHALL 支持将某个 S3 配置设为激活，激活时同时取消其他配置的激活状态。

#### Scenario: 激活某配置
- **WHEN** 用户调用 `POST /settings/storage/{id}/activate`
- **THEN** 该配置 `is_active=true`，其他全部置为 false

#### Scenario: 切回本地存储
- **WHEN** 用户调用 `POST /settings/storage/deactivate-all`
- **THEN** 所有 S3 配置取消激活，新附件改用本地存储

### Requirement: 测试连接
系统 SHALL 提供测试 S3 连接性的接口，返回是否成功 + 详细原因。

#### Scenario: 测试现有配置
- **WHEN** 用户调用 `POST /settings/storage/{id}/test`
- **THEN** 系统检查存储桶访问能力，返回 `{ success: bool, message: string }`；连接检查通过不等同于所有对象读写权限均已验收

#### Scenario: 测试未保存的配置
- **WHEN** 用户在创建表单中点击「测试连接」（提交临时配置）
- **THEN** 系统使用临时配置测试，不持久化

### Requirement: 附件迁移
系统 SHALL 支持将已存在附件从一个存储后端批量迁移到另一个，包含预览（不实际迁移）与执行两个阶段。

#### Scenario: 预览迁移
- **WHEN** 用户调用 `POST /storage/migration/preview`
- **THEN** 系统返回附件总数、需迁移数量及已在目标存储的数量，不修改任何数据

#### Scenario: 执行迁移
- **WHEN** 用户调用 `POST /storage/migration/execute`
- **THEN** 系统逐个复制文件并更新附件的存储配置与路径，保留原文件和 API 附件标识，返回迁移 / 跳过 / 失败统计

#### Scenario: 迁移失败容错
- **WHEN** 单个附件迁移失败
- **THEN** 系统记录错误并继续其余附件，迁移结束后返回失败列表

### Requirement: 删除配置
系统 SHALL 允许用户删除自己的 S3 配置，但配置仍有关联附件时必须先迁移附件，删除请求返回 409。

#### Scenario: 删除无附件的配置
- **WHEN** 用户调用 `DELETE /settings/storage/{id}`，且该配置没有关联附件
- **THEN** 系统物理删除该配置

### Requirement: URL 访问控制
系统 SHALL 对附件执行公开/私有权限检查：S3 后端在授权后重定向至限时预签名 URL，本地后端通过 FastAPI 附件路由返回文件。所有本地附件响应 SHALL 携带 `Content-Security-Policy: sandbox` 与 `X-Content-Type-Options: nosniff`，禁止 `.svg` 以 `inline` 方式同源渲染；默认关闭新 `.svg` 文件上传（可通过 `ALLOW_SVG_UPLOAD=true` 显式开启）。部署不得直接公开私有媒体目录。

#### Scenario: 历史 SVG 附件强制下载与沙箱隔离
- **WHEN** 客户端请求已有 `.svg` 附件的 `/api/v1/attachments/files/{pk}/preview`
- **THEN** 服务端返回 `Content-Disposition: attachment` 与 `Content-Security-Policy: sandbox`，阻止浏览器在同源执行内嵌脚本

#### Scenario: 默认拒绝新上传 SVG
- **WHEN** `ALLOW_SVG_UPLOAD=false`（默认）且用户上传 `.svg` 文件
- **THEN** 系统返回 400，提示不支持的文件类型

### Requirement: 移动草稿附件与文件请求保护
移动端 SHALL 默认上传私有附件，文件请求 SHALL 支持一次 401 刷新、按媒体类型/大小区分的有限超时（视频或大文件放宽至 180 秒，其余保持 60 秒）、独立请求取消（`AbortSignal`）、会话切换隔离及 FastAPI 真实错误透出。

#### Scenario: 编辑页上传失败展示真实原因
- **WHEN** 用户在编辑器添加附件并触发上传，服务端返回 400（如超过大小限制）或请求超时
- **THEN** 编辑器保留本机附件副本，并向用户展示服务端返回或超时对应的真实错误原因，不以笼统文案吞掉原始错误

#### Scenario: 视频附件使用放宽超时且可中止
- **WHEN** 移动端上传视频或超过 5MB 的附件
- **THEN** 文件请求使用 180 秒超时窗口，并支持通过外部 `AbortSignal` 立即中止请求并释放忙碌状态
