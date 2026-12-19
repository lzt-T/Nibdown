# Proposal

## Why

当前 Nibdown 的应用外壳（`TopBar`、`SidebarTree`、`MobileDrawer`、`FileActionDialog`、`UnsavedDialog` 与通知提示）完全由原生 HTML 和 495 行全局 `src/styles/layout.css` 手写实现，存在明显体验与可维护性短板：弹窗与抽屉缺少 Portal、焦点陷阱、`Escape` 关闭与进出场过渡动画；移动端窄屏顶栏拥挤且笔记列表操作按钮常驻易误触；主题切换只能盲点循环；目录树缺少右键与更多操作菜单。同时，项目核心编辑器 `zt-react-milkdown` 内部已采用 **Tailwind CSS v4 + shadcn/ui（基于 `radix-ui`）**，外壳统一到同一技术栈可以消除生态割裂、复用底层原语依赖，并继续保持 Nibdown 的纸墨极简写作体验。

## What Changes

- **引入 Tailwind CSS v4 + shadcn/ui + Sonner 基础设施**：通过 `pnpm` 配置 Tailwind CSS v4、shadcn/ui（`components.json`、`src/lib/utils.ts`）与 `sonner` 通知组件，并增加 CSS `@layer` 兼容性降级处理，覆盖 `src-tauri/tauri.conf.json` 声明的最低平台 WebView（macOS 11+ / iOS 14+ / Android API 24+）。
- **保持纸墨极简 Token 体系并统一暗色驱动**：保留 `src/styles/theme.css` 中的 hex/rgba `--nb-*` 纸墨配色变量，将其映射至 shadcn 语义 Token，并通过 `@custom-variant dark` 复用既有 `[data-theme="dark"]` 切换机制。
- **按需落地 10 个 UI 原语（`src/components/ui/`）**：`button`、`input`、`badge`、`dialog`、`alert-dialog`、`sheet`、`dropdown-menu`、`context-menu`、`tooltip`、`sonner`。
- **全量迁移并升级 6 块现有外壳 UI 及新增交互**：
  - `FileActionDialog` 与 `UnsavedDialog` 迁移至 `Dialog` / `AlertDialog`（补齐 Portal、焦点陷阱、非忙态 `Escape` 关闭与过渡动画，忙态阻止误关闭）。
  - `MobileDrawer` 迁移至左侧滑出 `Sheet`（保留安全区适配），并将笔记项常驻的编辑/删除按钮收敛为单点 `...` `DropdownMenu` 以降低触控误触。
  - `SidebarTree` 新增桌面端右键 `ContextMenu` 与行尾 `...` `DropdownMenu`，文件夹支持新建笔记/新建子目录/重命名/删除，文件支持重命名/删除。
  - `TopBar` 在桌面端补充带快捷键提示的 `Tooltip`，将主题与语言切换升级为显式 `DropdownMenu` 单选；移动端窄屏将导入、导出、主题、语言收纳至右上角溢出菜单。
  - 通知提示从手写单条定时器迁移为 `Sonner` 队列，并保持对移动端 `--nb-keyboard-offset` 与安全区的避让。
  - 移除 495 行全局 `src/styles/layout.css`，仅在 `src/styles/theme.css` 中保留少量 `.zt-md-editor` 容器覆写与基础全局样式。
- **明确不纳入本次变更（Out of Scope）**：快捷命令面板（`Ctrl/Cmd+K` / `cmdk`）、移动端手势拖拽抽屉（`vaul`）、Rust 后端与 Tauri Capabilities 调整、`zt-react-milkdown` 编辑器内部样式改造。

## Capabilities

### New Capabilities
- 无（本次为既有外壳体验升级与新交互补充，沿用既有能力边界）。

### Modified Capabilities
- `app-foundation`: 桌面端顶栏补充快捷键 `Tooltip`，移动端顶栏通过溢出菜单收纳次要操作并使用 `Sheet` 侧滑抽屉，软键盘避让覆盖编辑器与活跃 Toast；新增外壳 UI 原语可访问性与最低平台 WebView CSS 兼容性要求。
- `workspace-file-management`: 文件与目录生命周期操作补充桌面端右键菜单与行尾更多菜单、移动端列表项单点更多菜单防误触，以及基于 `Dialog` / `AlertDialog` 的非忙态 `Escape` 关闭与忙态防误关行为。
- `theme-and-i18n`: 主题（`light` / `dark` / `system`）与语言（`zh-CN` / `en-US`）切换升级为带当前选中态的显式下拉菜单，并同步覆盖所有新增菜单、Tooltip 与弹窗文案。

## Impact

- **前端配置与依赖**：调整 `package.json`、`pnpm-lock.yaml`、`vite.config.ts`，新增 `components.json`、`src/lib/utils.ts`；新增依赖 `radix-ui`（与 `zt-react-milkdown` 同生态复用）、`class-variance-authority`、`clsx`、`tailwind-merge`、`sonner`，开发依赖 `tailwindcss`、`@tailwindcss/vite`、`tw-animate-css`、`@csstools/postcss-cascade-layers`。
- **样式与组件**：重构 `src/styles/theme.css`，删除 `src/styles/layout.css`，更新 `src/App.tsx`；新增 `src/components/ui/` 下 10 个原语文件；改造 `src/components/TopBar/index.tsx`、`src/components/SidebarTree/index.tsx`、`src/components/MobileDrawer/index.tsx`、`src/components/FileActionDialog/index.tsx`、`src/components/UnsavedDialog/index.tsx`、`src/pages/editor-workspace/index.tsx` 及 `src/pages/editor-workspace/hooks/useWorkspaceActions.ts`。
- **国际化**：在 `src/i18n/messages.ts` 补充更多操作、主题菜单、语言菜单、快捷键提示等中英文文案键。
- **后端与安全边界**：`src-tauri/` Rust 代码、Capabilities 权限及 `tauri.conf.json` 中的 CSP（已允许 `style-src 'self' 'unsafe-inline'`）均无需变更。
