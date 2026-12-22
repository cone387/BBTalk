# 认证（auth）

> 描述用户注册、邮箱验证码、密码与验证码登录、密码重置、邮箱换绑、JWT 颁发与刷新、登出、删除账户等认证能力。

## Purpose

本系统采用 User / Identity 分离的纯邮箱认证模型：`cb_users.email` 经规范化（去首尾空白并转小写）与格式校验后作为唯一主登录标识；`cb_users.username` 保留为内部不透明唯一句柄（新账号生成 `u_<12hex>`，既有账号保留原有值），确保公开动态与评论接口永不泄露邮箱。`Identity(identity_type='password').identifier` 与 `User.email` 始终同步。

`cb_email_codes` 存储 6 位数字验证码的 HMAC-SHA256 摘要（10 分钟有效、同 `(email, purpose)` 60 秒数据库冷却、最多 5 次错误尝试），支持多 worker 进程无 Redis 协同。

API 3.0 使用字符串 `sub` 和 `purpose: access|refresh`，Cookie 为 `cb_session` / `cb_csrf`，写请求须带 `X-CSRF-Token`。旧令牌和会话必须重新登录。历史 PBKDF2/scrypt 密码在版本迁移中无损转换为原生 JSON 编码，原密码不变。
## Requirements
### Requirement: 认证策略查询
系统 SHALL 提供 `GET /api/v1/bbtalk/auth/policy`（`Cache-Control: no-store`），返回 `{ registration_enabled, email_code_enabled, email_verification_required, password_recovery_enabled }`。

#### Scenario: 自托管无 SMTP 模式
- **WHEN** `EMAIL_HOST` 为空且未强制开启 `EMAIL_VERIFICATION_REQUIRED`
- **THEN** 返回 `email_code_enabled=false`、`email_verification_required=false`、`password_recovery_enabled=false`

#### Scenario: 严格校验但未配置 SMTP
- **WHEN** `EMAIL_VERIFICATION_REQUIRED=true` 且 `EMAIL_HOST` 为空
- **THEN** `email_code_enabled=false` 且 `email_verification_required=true`，注册与邮箱换绑接口返回 503（`code='email_auth_disabled'`）

### Requirement: 邮箱验证码发送
系统 SHALL 提供 `POST /api/v1/bbtalk/auth/email-code/send`，支持 `purpose` 为 `register`、`login`、`reset_password`，返回 200 `{ message, cooldown_seconds }`。

#### Scenario: 60 秒发送冷却
- **WHEN** 同一规范化邮箱与用途在 60 秒内重复请求发送验证码
- **THEN** 返回 HTTP 429（`code='rate_limited'`、`retry_after`）及 `Retry-After` 响应头

#### Scenario: 登录与找回密码防枚举
- **WHEN** `purpose` 为 `login` 或 `reset_password` 且邮箱不存在或未激活
- **THEN** 不写入 `cb_email_codes` 记录，并返回与已注册邮箱一致的中性 200 响应

#### Scenario: 注册重复邮箱拦截
- **WHEN** `purpose` 为 `register` 且规范化邮箱已存在
- **THEN** 返回 HTTP 400（`code='email_already_exists'`）

### Requirement: 用户注册
系统 SHALL 提供 `POST /api/v1/bbtalk/auth/register` 接口，接受 `username` + `password`（可选 `email`、`display_name`），执行与修改密码一致的密码复杂度校验（至少 8 位、非纯数字、拒绝常见弱口令且不得与用户名相同），创建 User + 密码 Identity，并直接返回 JWT token 对。

#### Scenario: 弱密码拒绝
- **WHEN** 注册提交的 `password` 长度小于 8、为纯数字、命中常见弱口令或与 `username` 相同
- **THEN** 系统返回 400 与明确中文原因，不创建用户

### Requirement: 邮箱密码与验证码登录
系统 SHALL 提供 `POST /api/v1/bbtalk/auth/token`（`{ email, password }`）、`POST /api/v1/bbtalk/auth/token/code`（`{ email, code }`）与 `POST /auth/login`（Cookie+CSRF），按规范化小写邮箱认证用户。

#### Scenario: 密码登录成功
- **WHEN** 邮箱与密码正确（忽略邮箱大小写与首尾空白）
- **THEN** `/auth/token` 返回 200 `{ access, refresh, user }`，`/auth/login` 返回 200 `UserOutput` 并设置 `cb_session`/`cb_csrf`

#### Scenario: 验证码登录成功
- **WHEN** `/auth/token/code` 提交有效的 `login` 6 位验证码
- **THEN** 一次性消费验证码，返回 200 `{ access, refresh, user }` 并更新 `last_login`

#### Scenario: 登录凭据或验证码无效
- **WHEN** 密码错误、提交用户名而非邮箱、或验证码无效/过期/重放/超过尝试次数
- **THEN** 返回 HTTP 401（`code='invalid_credentials'` 或 `code='invalid_code'`）

### Requirement: 密码重置
系统 SHALL 提供 `POST /api/v1/bbtalk/auth/password/reset`，接受 `{ email, code, new_password }`，校验 `reset_password` 验证码与新密码强度后更新密码。

#### Scenario: 重置成功并使旧会话失效
- **WHEN** 验证码与新密码有效
- **THEN** 更新密码哈希、递增 `credential_version`、清理 `SessionToken` / `DesktopAuthorization` / `EmailCode` 并返回 200

### Requirement: Token 刷新
系统 SHALL 提供 `POST /api/v1/bbtalk/auth/token/refresh`，使用未过期的 refresh token 换取新的 access token。

#### Scenario: 刷新成功
- **WHEN** 提交有效 refresh token
- **THEN** 返回新的 access/refresh token 对

#### Scenario: refresh 已过期或被撤销
- **WHEN** 提交无效 refresh token
- **THEN** 返回 401

### Requirement: 登出（撤销令牌）
系统 SHALL 提供 `POST /api/v1/bbtalk/auth/token/revoke`，撤销 refresh token 使其失效。

#### Scenario: 客户端登出
- **WHEN** 用户点击「退出登录」
- **THEN** 客户端调用令牌撤销接口并清除本地存储的 token

### Requirement: 当前用户信息与邮箱换绑
系统 SHALL 提供 `GET /api/v1/bbtalk/user/me` 与 `PATCH /api/v1/bbtalk/user/me`（仅修改 `display_name`、`avatar`、`bio`，禁止直接修改 `email`），并提供 `POST /api/v1/bbtalk/user/email/send-code` 与 `POST /api/v1/bbtalk/user/email/confirm`。

#### Scenario: PATCH /user/me 不允许直接改绑邮箱
- **WHEN** 向 `PATCH /user/me` 提交 `email` 字段
- **THEN** 用户的 `email` 保持不变

#### Scenario: 原子换绑邮箱
- **WHEN** 通过验证码（或无 SMTP 模式下通过当前密码）确认新邮箱
- **THEN** 在同一事务内更新 `User.email` 与 `Identity(password).identifier`，旧邮箱立即不可登录

### Requirement: 删除账户
系统 SHALL 提供 `POST /api/v1/bbtalk/user/delete-account`，要求二次密码确认，删除该用户在数据库中的所有数据（BBTalk、Tag、Comment、Attachment 元数据、StorageSettings、Token 与会话），并在提交后彻底清理该用户的本地/S3 物理附件文件及服务端账号备份目录。

#### Scenario: 注销同步清理物理附件与备份
- **WHEN** 用户提交正确密码确认注销，且其名下存在本地/S3 附件与服务器备份文件
- **THEN** 系统删除数据库记录后同步移除对应的物理附件文件与 `BACKUP_ROOT` 下该账号备份目录，并返回成功响应

#### Scenario: 远程 S3 清理异常不阻断注销
- **WHEN** 注销期间某个外部 S3 对象删除因网络原因失败
- **THEN** 系统记录脱敏告警日志并继续清理其余本地附件与备份，不回滚已确认的账号注销

### Requirement: 桌面端 PKCE 交换
系统 SHALL 提供 `POST /api/v1/bbtalk/auth/desktop/authorize` 与 `POST /api/v1/bbtalk/auth/desktop/exchange`，换取 `{ access, refresh, email, display_name, username }`。

#### Scenario: 授权码兑换成功
- **WHEN** 桌面端提交有效的一次性授权码与匹配的 PKCE `code_verifier`
- **THEN** 返回 `{ access, refresh, email, display_name, username }` 并立即作废该授权码

### Requirement: 移动端 token 持久化

移动端 SHALL 使用 `expo-secure-store` 保存 access/refresh token，避免明文存储；本机用户缓存与凭据 SHALL 绑定当前服务地址，恢复过程 SHALL 防止旧会话的异步结果污染新会话。

#### Scenario: 应用重启后免登录
- **WHEN** 用户上次登录后关闭 App，再次打开，且当前服务地址存在合法用户缓存和凭据
- **THEN** 客户端从 SecureStore 读取凭据并立即恢复本机会话，不等待网络；access token 过期时后台刷新

#### Scenario: 网络不可用或请求挂起
- **WHEN** 已有合法缓存用户，令牌刷新或资料查询因断网、慢网或服务无响应未完成
- **THEN** 不阻塞进入首页与本机编辑，网络写入仍须遵守服务器认证结果

#### Scenario: 没有可用用户缓存
- **WHEN** 首次启动、缓存缺失或损坏且无法在有限等待内获取合法用户资料
- **THEN** 不伪造用户或暴露其他账号数据，进入登录流程；不把该场景视作已支持首次离线登录

#### Scenario: 后台明确拒绝刷新
- **WHEN** 恢复本机会话后，后台刷新收到 401/403
- **THEN** 清除该会话认证并引导重新登录，已有草稿及队列仍按原账号隔离

#### Scenario: 恢复过程中切换服务或账号
- **WHEN** 凭据恢复、资料请求或持久化期间 session generation 改变
- **THEN** 旧恢复过程不建立新会话、不覆盖新账号资料或使用新服务发送旧凭据

### Requirement: 客户端自动续期
Web、iOS/Android 和桌面端 SHALL 在 access token 到期前主动刷新，并在多个请求同时触发刷新时复用同一个刷新请求。

#### Scenario: 到期前刷新
- **WHEN** access token 距离过期小于 5 分钟
- **THEN** 客户端使用 refresh token 获取新 token 并更新本地存储，不中断用户操作

#### Scenario: 短暂网络故障
- **WHEN** 刷新请求因网络错误或临时 5xx 失败
- **THEN** 客户端保留现有登录态并持续重试，不立即清除 token

#### Scenario: refresh token 明确失效
- **WHEN** 服务端返回 401/403 表示 refresh token 过期或已撤销
- **THEN** 客户端清除认证信息并引导用户重新登录

### Requirement: Identity 扩展接口
系统 SHALL 在 Identity 表中预留 `provider` / `provider_user_id` 字段，便于后续接入 OAuth、微信、邮箱验证码等登录方式而无需修改 User 表。

#### Scenario: 扩展新登录方式不破坏已有账号
- **WHEN** 为用户绑定新的认证方式（如 OAuth 或第三方登录）
- **THEN** 仅新增对应的 Identity 记录而不修改 `cb_users` 表结构或已有密码 Identity
