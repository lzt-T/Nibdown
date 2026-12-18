# Design

## Context

`D:\selfProjects\Nibdown` 目前仅完成 `openspec/` 目录初始化（`schema: spec-driven`），尚无任何项目源码。本机已具备 `node v22.18.0` 与 `pnpm 12.21.0`，**尚未安装 Rust 工具链（`rustup` / `rustc` / `cargo`）**。项目目标是构建开源跨平台 Markdown 编辑器 **Nibdown**，动机与核心能力范围见 [proposal.md](./proposal.md) 及 `specs/*/spec.md`。

前端核心编辑器已选定 `zt-react-milkdown@0.1.44`（依赖 `react >= 18`、`react-dom >= 18`），其已内置 Milkdown 7（CommonMark + GFM）、KaTeX 数学公式、Prism/refractor 代码高亮、`remark-cjk-friendly`、Frontmatter、Slash 菜单、选区工具栏与文档内搜索替换，并提供受控/非受控值、`theme`（`'light' | 'dark'`）、`locale`（`'zh-CN' | 'en-US'`）、`readOnly`、`debounceMs`、`shortcutMode`（`'modShift' | 'modAlt'`）、`headerSlot` 及 `imageUpload`（`{ upload, maxFileSize, allowedProtocols }`）等完整接口。

## Goals / Non-Goals

**Goals:**
- 建立一套清晰分层的 **Tauri 2.0 + React 18+ + TypeScript + Vite + pnpm + Rust** 工程架构，同时支持 Windows、macOS、iOS 与 Android。
- 通过 `StorageAdapter` 抽象屏蔽桌面端原生文件系统与移动端沙盒文档目录 + 系统文档选择器差异。
- 实现安全的本地图片落盘（`./assets/<filename>`）与 `nibdown-file:` 自定义协议预览，确保磁盘 Markdown 文件保持标准可移植路径。
- 保持代码组织简洁、职责明确，并具备可自动化验证的前后端核心单元测试策略。

**Non-Goals:**
- 本阶段不引入工作区跨文件全文检索索引（如 `tantivy`）、HTML/PDF 导出引擎或远端同步（WebDAV / Git / S3）。
- 不引入复杂状态框架或额外富文本/代码编辑器双引擎（源码模式使用轻量文本编辑视图即可）。

## Architecture & Directory Layout

### 1. 前端目录结构（`src/`，统一使用 `@/` 路径别名）

```text
src/
 ├── pages/               # 页面容器：EditorWorkspacePage（桌面与移动端共用壳层）
 ├── components/          # UI 组件：TopBar、SidebarTree、MobileDrawer、SourceEditor、Dialogs
 ├── hooks/               # 组合 Hook：useKeyboardShortcuts、useViewportAvoidance、useDirtyGuard
 ├── stores/              # 状态管理：workspaceStore、documentStore、preferencesStore
 ├── services/
 │    ├── storage/        # StorageAdapter 接口与 desktop / mobile 适配器实现
 │    └── markdown/       # 图片相对路径 <-> nibdown-file: URI 双向转换与校验
 ├── i18n/                # zh-CN / en-US 文案字典与翻译 Hook
 └── types/               # 统一领域类型（WorkspaceNode、DocumentState、AppPreferences）
```

### 2. Rust 后端目录结构（`src-tauri/src/`）

```text
src-tauri/src/
 ├── lib.rs               # Tauri 2.0 Builder 入口（同时服务桌面端与移动端 crate_type）
 ├── main.rs              # 桌面端可执行入口
 ├── state.rs             # AppState（当前授权工作区根目录、活动文档目录、移动端文档根目录）
 ├── error.rs             # 统一 AppError 枚举与可序列化前端错误映射
 ├── fs/                  # 目录树扫描、原子写入（同目录临时文件 + rename）、路径规范化校验
 ├── protocol/            # nibdown-file 自定义 URI 协议处理器与 MIME 白名单
 └── commands/            # workspace / document / asset Tauri Commands
```

## Decisions

### Decision 1: 采用 Tauri 2.0 + React + `zt-react-milkdown` 替代 Flutter 或 Electron
- **Rationale**: `zt-react-milkdown` 已解决了 Markdown 编辑中最耗时的中文 IME 输入、公式、表格、高亮与查找替换问题；Tauri 2.0 支持直接复用 pnpm/npm 生态的同时覆盖四端，安装包远小于 Electron，且 Rust 层可直接承接安全文件 I/O 与自定义协议。
- **Alternatives Considered**:
  - *Flutter + Rust*：需从头开发富文本/Markdown 编辑器并反复踩四端输入法与选区坑，无法复用 `zt-react-milkdown`。
  - *Electron*：仅支持桌面端，无法打包 iOS 与 Android，且内存与包体积显著更大。

### Decision 2: 磁盘持久化便携相对路径（`./assets/...`）+ `nibdown-file:` 自定义协议预览
- **Rationale**:
  - 为保证 `.md` 文件离开 Nibdown 仍可被其他编辑器/GitHub 正常识别，磁盘文本中一律保留相对路径（如 `./assets/20261218-abc123.png`）。
  - 打开文档或粘贴图片时，前端通过 `markdown/imagePathMapper` 将受权范围内的相对路径临时映射为 `nibdown-file:` URI 传给 `MilkdownEditor`（配置 `allowedProtocols: ['nibdown-file:']`）；保存前或切入源码模式时再逆向还原为相对路径。
  - Rust 侧自定义 `nibdown-file` 协议对所有路径执行 `canonicalize()` 规范化，并严格校验其位于 `AppState` 当前记录的**授权根目录集合**（当前打开的工作区根目录、当前活动单文件所在目录、或移动端应用文档目录）之内，同时仅允许图片扩展名/MIME 返回，从根源阻断 `..` 路径遍历与越权读取。
  - **跨端协议主机名适配注意**：Tauri 2.0 在 Windows WebView2 中默认可能将自定义协议映射为 `http://nibdown-file.localhost/...`，而在 macOS/iOS/Android WebView 中表现为 `nibdown-file://localhost/...`。统一使用 Tauri 官方 `register_asynchronous_uri_scheme_protocol`（或 `register_uri_scheme_protocol`）及相对规范化 URI 构造工具函数封装该差异，避免硬编码平台分支散落业务层。
- **Alternatives Considered**:
  - *Data URL 内联图片*：会导致 `.md` 文件体积膨胀至数 MB，严重拖慢编辑器序列化与 Git Diff。
  - *完全放开 `asset:` 全局范围*：权限过宽，若不收敛到当前工作区/文档目录存在跨目录文件泄露风险。

### Decision 3: `StorageAdapter` 统一桌面端与移动端文件访问模型
- **Rationale**:
  - 桌面端（Windows / macOS）通过 Rust 命令直接访问用户选定的任意本地工作区目录或单文件，实现递归树扫描（忽略 `.git`、`node_modules` 及以 `.` 开头的隐藏目录）与同目录临时文件原子写入（`tempfile` + `persist`/rename）。
  - 移动端（iOS / Android）受限于系统沙盒与 Android SAF 权限模型，首版以应用私有 `Document` 目录作为默认笔记空间（保障开箱即用、支持自由增删改与 `assets/` 图片落盘），并通过系统文件选择器命令提供外部 `.md` 文件的导入（复制到本地空间或受权读取）与导出（另存到系统位置）。
- **Alternatives Considered**:
  - *移动端强制用户先挂载外部云盘/外部系统目录*：在 Android SAF / iOS Security-Scoped Bookmark 上手路径复杂且易阻塞首次使用体验。

### Decision 4: 轻量源码模式实现与无损往返状态保护
- **Rationale**:
  - 源码模式采用轻量的等宽字体 `<textarea>`（或极简源码视图）直接绑定经相对路径还原后的纯净 Markdown 文本，不额外引入 CodeMirror 6，避免包体积和双引擎同步复杂度。
  - 进入源码模式前，先从统一规范的当前文档内容导出相对路径版本并与进入前快照比对；仅当用户在源码模式真正修改字符时才标记脏状态并回写 `MilkdownEditor`，确保"查看源码后切回"不产生误触发的未保存标记。
- **Alternatives Considered**:
  - *嵌入 CodeMirror 6 作为源码编辑器*：虽然有源码高亮，但会使首版 bundle 明显增大，可作为二期增强项平滑替换 `SourceEditor` 组件。

### Decision 5: 主题与国际化运行时状态同步
- **Rationale**:
  - 使用轻量 Store 持久化用户偏好（主题 `light | dark | system`、语言 `zh-CN | en-US`、最近工作区/文件列表），当处于 `system` 时监听 `prefers-color-scheme` 媒体查询并同步写入根元素 `data-theme` 与 `MilkdownEditor` 的 `theme` prop；语言切换同步更新自研外壳文案与 `MilkdownEditor` 的 `locale` prop。
  - 因 `zt-react-milkdown` 文档明确说明运行时修改 `theme` 与 `locale` 不会重建编辑器实例、保留文档与撤销历史，UI 层无需在切换时销毁重建 `MilkdownEditor`。

## Risks / Trade-offs

- **[本机环境缺少 Rust 与平台 SDK]** → 在 `tasks.md` Phase 0 明确列出 `rustup`/MSVC C++ Build Tools/Android NDK 安装前置检查，并为 macOS/iOS 补充 GitHub Actions macOS Runner 构建工作流，不阻塞 Windows 与 Android 本地推进。
- **[Windows WebView2 与 Apple/Android WebView 自定义协议 URL 表现差异]** → 在协议封装层集中处理 URI 解析与前缀生成，并在 Windows 桌面端及 Android 真机/模拟器联调阶段进行重点冒烟验证。
- **[移动端软键盘弹出遮挡编辑器底部与 Slash/Tooltip 浮层定位]** → 前端引入 `visualViewport` 高度监听（配合 `env(safe-area-inset-*)`）动态收缩主编辑区滚动容器高度，避免被软键盘覆盖，并在 Android 上实测 `zt-react-milkdown` 选区浮层表现。
- **[`zt-react-milkdown` 全量同步加载 `refractor/all` 带来的初始 JS 体积开销]** → 在 `vite.config.ts` 合理拆分 vendor chunk，并将主编辑区按需异步加载，保障首屏外壳秒开。
- **[桌面端原生快捷方式与编辑器内置快捷键冲突]** → 明确截获 `Ctrl/Cmd+S`、`Ctrl/Cmd+O` 等全局文件操作，将 `MilkdownEditor` 的 `shortcutMode` 设为与宿主不冲突的模式（默认 `modShift` 并按平台实测调整）。

## Verification Strategy

1. **Rust 单元测试（`cargo test`）**：验证路径规范化与逃逸拦截（`..`、符号链接逃逸、非图片后缀、未授权目录拒绝）、原子写入成功与失败不破坏原文件、以及目录树过滤规则（跳过 `.git`、`node_modules`、隐藏目录）。
2. **前端单元测试（Vitest）**：验证相对路径（`./assets/...`、`assets/...`）与 `nibdown-file:` URI 双向转换（含含空格/中文文件名、不误改 `https://` 与代码块内文本）、脏状态与源码模式往返判定逻辑。
3. **端到端冒烟验证**：在 Windows 桌面端与 Android 模拟器/真机上完整走通打开工作区/新建笔记、所见即所得编辑与搜索替换、粘贴图片落盘预览、切换源码模式保存、切换主题/语言以及未保存拦截流程。
