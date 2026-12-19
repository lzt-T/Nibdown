# Design

## Context

动机与改造范围见 [proposal.md](./proposal.md)。当前与技术方案直接相关的现状与约束如下：

- **现有外壳结构**：`src/App.tsx` 直接引入 `src/styles/theme.css`（92 行纸墨极简 hex/rgba `--nb-*` 变量）和 `src/styles/layout.css`（495 行全局样式），渲染 `src/pages/editor-workspace/index.tsx` 及 6 块外壳 UI（`TopBar`、`SidebarTree`、`MobileDrawer`、`FileActionDialog`、`UnsavedDialog` 与基于单条定时器的 `notice` Toast）。
- **主题驱动机制**：`src/hooks/useThemeSync.ts` 将解析后的主题写入 `document.documentElement.dataset.theme`（`light` / `dark`），并同步调用 Tauri 原生窗口 `setTheme`。
- **嵌入式编辑器同栈与隔离**：核心依赖 `zt-react-milkdown@0.1.44` 内部已使用 `radix-ui`、`class-variance-authority`、`clsx`、`tailwind-merge`、`tailwindcss` v4 和 `tw-animate-css`，其产物 `dist/style.css` 已对 `.zt-md` 作用域隔离且在构建后执行 `@csstools/postcss-cascade-layers` 降级处理。
- **平台 WebView 与 CSP 约束**：`src-tauri/tauri.conf.json` 声明 `macOS >= 11.0`、`iOS >= 14.0`、`Android minSdkVersion >= 24`。WebKit 14 不原生支持 CSS `@layer`、`oklch()` 与部分 `color-mix()` 语法；CSP 当前为 `style-src 'self' 'unsafe-inline'`，允许 Radix Portal 与 Sonner 动态定位样式注入，无需放宽安全策略。
- **构建与测试现状**：包管理器为 `pnpm`，构建脚本为 `tsc --noEmit && vite build`，`vite.config.ts` 中 `manualChunks` 目前拆分了 `react-vendor` 与 `milkdown-vendor`；测试框架为 `vitest` + `jsdom`。

## Goals / Non-Goals

**Goals:**
- 以最小依赖增量引入 **Tailwind CSS v4 + shadcn/ui（`radix-ui`）+ `sonner`**，与 `zt-react-milkdown` 技术栈对齐并复用底层依赖。
- 保持既有纸墨极简配色与 `[data-theme="light" | "dark"]` 驱动机制，同时保证最低平台 WebView（macOS 11+ / iOS 14+ / Android API 24+）的 CSS 兼容性。
- 按需封装 10 个可复用的 UI 原语并完成 6 块外壳 UI 的全量迁移及新增交互（桌面右键/溢出菜单、移动端单点更多菜单、快捷键 Tooltip、主题/语言显式单选下拉菜单、移动端顶栏溢出收纳）。
- 彻底移除 495 行全局 `src/styles/layout.css`，收敛样式到组件自身与精简后的 `src/styles/theme.css`。

**Non-Goals:**
- 不引入 `cmdk`（快捷命令面板）或 `vaul`（移动端拖拽手势抽屉）。
- 不修改 `src-tauri/` 后端、Tauri Capabilities 权限、CSP 或 `zt-react-milkdown` 内部实现。
- 不改变既有文档存储适配器、状态 Store 业务语义（仅清理 `useWorkspaceActions` 中的单条 `notice` 状态与定时器）。
- 不将 Nibdown 改造成 B 端后台风格；保留 C 端纸墨阅读写作的克制留白、温润圆角与柔和边界。

## Decisions

### 1. Tailwind CSS v4 + `@csstools/postcss-cascade-layers` + 纸墨 Token 映射

- **选择**：
  - 安装开发依赖 `tailwindcss`、`@tailwindcss/vite`、`tw-animate-css`、`@csstools/postcss-cascade-layers`；安装运行时依赖 `radix-ui`、`class-variance-authority`、`clsx`、`tailwind-merge`、`sonner`。
  - 在 `vite.config.ts` 注册 `@tailwindcss/vite` 插件，并通过 Vite `css.postcss.plugins`（或 `postcss.config.js`）在生产构建链路引入 `@csstools/postcss-cascade-layers`，展开 CSS `@layer` 以兼容 Safari 14 / macOS 11 / iOS 14 WebKit。
  - 在 `src/styles/theme.css` 顶部引入 `@import "tailwindcss";` 与 `@import "tw-animate-css";`，声明 `@custom-variant dark (&:where([data-theme="dark"], [data-theme="dark"] *));`，沿用 `useThemeSync.ts` 的 `data-theme` 切换机制。
  - 保留既有 `--nb-*` hex/rgba 变量，并在 `:root` / `:root[data-theme='dark']` 中映射到 shadcn 语义变量（`--background`、`--foreground`、`--card`、`--popover`、`--primary`、`--secondary`、`--muted`、`--accent`、`--destructive`、`--border`、`--input`、`--ring`、`--radius`），**全部使用 hex/rgba 值**，不使用 `oklch()`。
  - 组件样式中避免使用 Tailwind v4 默认会生成 `color-mix(in oklab, ...)` 的透明度斜杠写法（如 `bg-primary/10`、`bg-black/40`）；改用预设语义变量（如 `--nb-bg-hover`、`--nb-accent-soft`、`--nb-danger-soft`）或明确 rgba 遮罩类（如 `bg-[rgba(0,0,0,0.42)]`）。
  - 删除 `src/styles/layout.css`，将少量无法被工具类直接替代的 `.zt-md-editor` 容器覆写、安全区高度/键盘偏移自定义属性与 Sonner 位置覆写保留在 `src/styles/theme.css`。
- **备选方案与权衡**：
  - *仅引入 `radix-ui` + CSS Modules*：无需处理 `@layer` 兼容，但按钮变体、弹层动画与布局仍需大量手写 CSS，且与 `zt-react-milkdown` 形成两套样式体系。
  - *直接套用 shadcn 默认 `oklch` 主题与 `class="dark"`*：需要改动 `useThemeSync.ts` 且在 iOS 14 / macOS 11 WebKit 上存在色彩失效风险。

### 2. UI 原语组织与根层 Provider / 打包策略

- **选择**：
  - 新增 `components.json`（配置 `baseColor: "neutral"`、`css: "src/styles/theme.css"`、路径别名 `@/components/ui` 与 `@/lib/utils`）与 `src/lib/utils.ts`（导出 `cn`）。
  - 在 `src/components/ui/` 按需创建 10 个组件：`button.tsx`、`input.tsx`、`badge.tsx`、`dialog.tsx`、`alert-dialog.tsx`、`sheet.tsx`、`dropdown-menu.tsx`、`context-menu.tsx`、`tooltip.tsx`、`sonner.tsx`。全部统一从 `radix-ui` 命名空间导出导入（与 `zt-react-milkdown` 保持一致）。
  - 在 `src/App.tsx` 根层包裹 `<TooltipProvider delayDuration={300}>` 并挂载 `<Toaster />`，传入 `resolvedTheme` 以保持 Sonner 主题实时同步。
  - 在 `vite.config.ts` 的 `manualChunks` 中评估拆分/共享策略，确保 `radix-ui` 不被重复打包到多个 chunk；必要时将 `radix-ui` 放入独立的 `ui-vendor` 或保留 Vite 默认去重与 `milkdown-vendor` 边界。
- **备选方案与权衡**：
  - *为每个组件单独安装 `@radix-ui/react-*` 包*：与 `zt-react-milkdown` 已引入的统一 `radix-ui` 包重复，增加依赖体积和锁文件噪声。

### 3. 外壳组件迁移与新交互设计

- **`TopBar`（`src/components/TopBar/index.tsx`）**：
  - 桌面端：保留切换侧栏、打开文件夹、打开文件、新建笔记、文档元数据（标题、未保存圆点、`Badge` 只读徽标）、模式分段切换（阅读写作/源码）、保存按钮；图标按钮外包 `Tooltip`（通过简洁平台判断显示 `⌘S` / `Ctrl+S`、`⌘O` / `Ctrl+O`）。
  - 主题与语言：在桌面端均改为 `DropdownMenu`（配合 `DropdownMenuRadioGroup` + `DropdownMenuRadioItem` 展示当前选中态），支持直选 `light` / `dark` / `system` 与 `zh-CN` / `en-US`。
  - 移动端：顶栏仅保留抽屉触发按钮、新建笔记、精简标题/状态、模式切换、保存按钮，并将「导入笔记、导出笔记、主题子菜单、语言子菜单」收敛到右上角 `...` `DropdownMenu` 中，保证 360px 窄屏不拥挤。
- **`SidebarTree`（`src/components/SidebarTree/index.tsx`）**：
  - 桌面端每个树节点行包裹 `ContextMenu`，同时在行尾（hover / focus-within / 菜单打开态可见）提供单点 `...` `DropdownMenu`；两处复用同一套菜单项配置（文件夹：`新建笔记`、`新建文件夹`、`重命名`、`删除`；文件：`重命名`、`删除`），删除项使用 destructive 语义色。
  - 保持未打开工作区时的「最近工作区 / 最近文件」展示与单点切换行为。
- **`MobileDrawer`（`src/components/MobileDrawer/index.tsx`）**：
  - 迁移至 `Sheet`（`side="left"`），保留顶部与底部 `env(safe-area-inset-*)` 适配与 `min(82vw, 310px)` 宽度。
  - 笔记列表项整行点击直接打开笔记；行尾将原来常驻的铅笔和删除两个小按钮合并为单个触控友好的 `...` `DropdownMenu`（仅包含重命名、删除），降低误触。
- **`FileActionDialog`（`src/components/FileActionDialog/index.tsx`）**：
  - `create-file` / `create-folder` / `rename` 使用 `Dialog` + `Input`；`delete` 使用 `AlertDialog`。
  - 通过 `open={modal !== null}` 受控管理开关；当 `busy === true` 时在 `onOpenChange`、`onEscapeKeyDown` 和 `onInteractOutside` / `onPointerDownOutside` 中阻止关闭。
  - `AlertDialogAction` 点击时调用 `event.preventDefault()` 后触发异步 `onConfirmDelete`，确保操作成功/失败前弹窗不提前关闭，校验与后端错误仍在弹窗内展示。
- **`UnsavedDialog`（`src/components/UnsavedDialog/index.tsx`）**：
  - 迁移至 `AlertDialog`，保留「取消 / 放弃更改 / 保存并继续」三项操作；`busy === true` 时禁止 `Escape` 或外部点击关闭，按钮点击阻止 `AlertDialogAction` 默认立即关闭行为。
- **Toast 通知（`src/components/ui/sonner.tsx` + `src/pages/editor-workspace/hooks/useWorkspaceActions.ts`）**：
  - 移除 `useWorkspaceActions` 中的 `notice` state 和 `noticeTimerRef`，`showNotice(text, isError)` 改为调用 `sonner` 的 `toast.error(text)` / `toast(text)`（保留函数签名以最小化对 `MarkdownEditorPane` 等调用方的改动）。
  - `<Toaster />` 设置 `position="bottom-center"`，并通过 `theme.css` 将 Sonner 容器的底部偏移绑定到 `calc(20px + env(safe-area-inset-bottom, 0px) + var(--nb-keyboard-offset, 0px))`，与原 `.nb-toast` 键盘避让语义完全一致。
- **国际化字典（`src/i18n/messages.ts`）**：
  - 仅补充本次新交互所需键：`moreActions`（更多操作）、`themeMenu`（外观主题）、`languageMenu`（界面语言）、`shortcutSave` / `shortcutOpenFile` 等（或直接复用 `i18n.save` + 平台快捷键后缀），中英文成对维护。

### 4. React 与工程规范对齐

- 所有新增与修改的导入统一使用 `@/` 路径别名；新增组件、函数与核心常量补充简洁简体中文注释。
- 单文件控制职责清晰，若 `TopBar` 或 `SidebarTree` 因菜单逻辑接近 500 行，按职责拆分出同目录辅助子组件或菜单配置。
- 将 `Desktop` 与 `Mobile` 差异收敛在 UI 表现层，不改变 `useWorkspaceActions`、`useDirtyGuard` 和各 Zustand Store 的数据流。

## Risks / Trade-offs

- **[Risk] 从 `DropdownMenu` / `ContextMenu` 打开受控 `Dialog` / `AlertDialog` 时，`document.body` 的 `pointer-events: none` 锁定可能残留导致页面无法点击**
  → Mitigation：在触发弹窗前使用 `onSelect`（或 `requestAnimationFrame` / 短延迟）让菜单先完成关闭流程，再打开目标弹窗；实施阶段手动验证「菜单 -> 重命名/删除 -> 取消/确定 -> 点击编辑器与侧栏」闭环，确保无点击锁死。
- **[Risk] Tailwind v4 Preflight 可能重置 `zt-react-milkdown` 编辑器内部标题、列表或按钮样式**
  → Mitigation：验证 `zt-react-milkdown/style.css` 的 `.zt-md:not(#\#)...` 选择器优先级是否压过 Preflight，并在 `EditorWorkspacePage` 中核查富文本排版（标题/列表/代码块/表格/公式）、Slash 菜单与选区工具栏。
- **[Risk] Safari 14 / macOS 11 WebKit 不支持 Tailwind v4 自动生成的 `@layer`、`oklch()` 或 `color-mix()`**
  → Mitigation：构建链路接入 `@csstools/postcss-cascade-layers` 展开 `@layer`；语义变量全部使用 hex/rgba；检查构建产物 `dist/assets/*.css` 中是否残留不兼容语法（尤其是 `oklch(` 与未展开的 `@layer `）。
- **[Risk] 移动端 `Sheet` 或 `DropdownMenu` 打开后点击「导入/导出/重命名/删除」可能触发焦点抖动或软键盘意外弹出**
  → Mitigation：从 `MobileDrawer` 切到 `FileActionDialog` 前先关闭 `Sheet`，并在 `Dialog` 输入框打开时保持正常 `autoFocus`；导入/导出动作保持先关抽屉再调系统选择器。
- **[Risk] 顶栏重构可能带来额外 JSX 重复（桌面菜单与移动端更多菜单里的主题/语言选项）**
  → Mitigation：用数据映射表（`THEME_OPTIONS`、`LOCALE_OPTIONS`）驱动菜单渲染，避免重复分支和多余样板。

## Migration Plan

1. **基础设施与兼容层**：安装依赖，新增 `components.json`、`src/lib/utils.ts`，配置 `vite.config.ts`（`@tailwindcss/vite` + `@csstools/postcss-cascade-layers` + chunk 策略），重构 `src/styles/theme.css` 映射纸墨 Token。
2. **落地 UI 原语**：在 `src/components/ui/` 创建 10 个按需 shadcn 原语，并在 `src/App.tsx` 挂载 `<TooltipProvider>` 与 `<Toaster />`。
3. **迁移浮层与通知**：升级 `FileActionDialog`、`UnsavedDialog`、`MobileDrawer` 及 `useWorkspaceActions`（切换 `sonner`）。
4. **迁移与增强主外壳**：补充 `src/i18n/messages.ts` 新文案，升级 `TopBar`、`SidebarTree`、`SourceEditor` 与 `EditorWorkspacePage` 页面布局。
5. **清理与验证**：删除 `src/styles/layout.css` 及孤儿引用，运行 `pnpm typecheck`、`pnpm test`、`pnpm build` 并检查产物 CSS 兼容性；在桌面端与窄屏移动端视口下验证全部关键交互闭环。
6. **回滚策略**：本次仅涉及前端外壳与样式依赖，不涉及数据格式或 Rust 后端变更；如遇严重 WebView 兼容回归，可直接通过 Git 回退对应提交恢复原样。
