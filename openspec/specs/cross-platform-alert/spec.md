# 跨平台弹窗（cross-platform-alert）

> 描述跨 iOS / Android / Web 端统一的 alert / confirm / action sheet 工具，及 Web 端 iOS 风格自定义 UI。

## Purpose

Expo Web 环境下 `Alert.alert()` 的回调按钮不可靠，浏览器原生 `window.alert/confirm/prompt` 又破坏视觉一致性。本能力提供一套统一的弹窗工具函数，Web 端使用与 iOS 一致的自定义弹窗 UI。
## Requirements
### Requirement: xAlert 通知弹窗
系统 SHALL 提供 `xAlert(title, message?)` 函数，在 Native 端调用 `Alert.alert`，在 Web 端调用 `webAlert` 渲染 iOS 风格弹窗。

#### Scenario: Native 端显示
- **WHEN** 在 iOS / Android 上调用 `xAlert('提示', '保存成功')`
- **THEN** 显示原生 Alert，包含一个「好的」按钮

#### Scenario: Web 端显示
- **WHEN** 在 Expo Web 上调用 `xAlert('提示', '保存成功')`
- **THEN** 渲染 iOS 风格弹窗（毛玻璃背景 + 圆角卡片 + 单按钮）

### Requirement: xConfirm 确认弹窗
系统 SHALL 提供 `xConfirm(title, message, onConfirm, onCancel?, options?)`，options 可指定 `confirmText` / `cancelText` / `destructive`。

#### Scenario: 确认与取消
- **WHEN** 用户点击确认或取消按钮
- **THEN** 对应回调被触发

#### Scenario: destructive 样式
- **WHEN** options.destructive=true
- **THEN** Native 端使用 `style: 'destructive'`，Web 端确认按钮显示红色

#### Scenario: Web 端按 Esc 取消
- **WHEN** 用户在 Web 端按 Esc 键
- **THEN** onCancel 被触发

### Requirement: xActionSheet 操作菜单

系统 SHALL 提供 `xActionSheet(title, options, onSelect)`，iOS 使用 `ActionSheetIOS`，Android 使用不受原生 Alert 三按钮限制的可滚动操作面板，开发预览 Web 使用底部滑出菜单。

#### Scenario: iOS 原生
- **WHEN** 在 iOS 上调用
- **THEN** 显示 iOS 原生 ActionSheet

#### Scenario: Android 完整操作列表
- **WHEN** 在 Android 上传入多于三个操作项
- **THEN** 所有操作均可访问，选择后仅调用对应的原始索引，不截断列表

#### Scenario: Android 取消和隐私保护
- **WHEN** 用户点击取消、遮罩、系统返回键，或菜单展示期间锁定、挂起、切换账号
- **THEN** 关闭面板，取消不执行业务操作，隐私失效后不能触发旧回调

#### Scenario: Web 底部菜单
- **WHEN** 在开发预览 Web 上调用
- **THEN** 渲染从底部滑出的 iOS 风格菜单，每项独立按钮，最下方为「取消」

#### Scenario: destructive 项标记
- **WHEN** 选项中某项 `destructive=true`
- **THEN** 该项在 iOS、Android 和开发预览 Web 中使用危险操作样式

### Requirement: Web 端 iOS 风格弹窗
`webAlert.ts` SHALL 渲染与 iOS Alert 一致的视觉：270 px 宽圆角卡片、毛玻璃背景、入场动画（scale + opacity）、出场动画。

#### Scenario: 深色模式自适应
- **WHEN** 系统处于深色模式（`prefers-color-scheme: dark`）
- **THEN** 弹窗使用深色配色

#### Scenario: 多层弹窗叠加
- **WHEN** 同时打开两个弹窗
- **THEN** 后打开的覆盖在前者上方（z-index 递增）

#### Scenario: 锁定 body 滚动
- **WHEN** 弹窗打开
- **THEN** `document.body.style.overflow = 'hidden'`，关闭后恢复

### Requirement: 全局禁用直接 Alert.alert
项目代码（除 `crossAlert.ts` 自身实现外）SHALL NOT 直接调用 `Alert.alert` / `window.alert` / `window.confirm` / `window.prompt`。

#### Scenario: 代码搜索零残留
- **WHEN** 在 `mobile/src/` 下搜索 `Alert.alert`
- **THEN** 仅 `crossAlert.ts` 内部命中，其他文件全部使用 xAlert / xConfirm / xActionSheet
