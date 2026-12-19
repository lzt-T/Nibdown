# Tasks

## 1. 基础设施与兼容层搭建

- [x] 1.1 使用 `pnpm` 安装运行时依赖（`radix-ui`、`class-variance-authority`、`clsx`、`tailwind-merge`、`sonner`）和开发依赖（`tailwindcss`、`@tailwindcss/vite`、`tw-animate-css`、`@csstools/postcss-cascade-layers`），并确认 `package.json` 与 `pnpm-lock.yaml` 更新一致且无多余 `@radix-ui/react-*` 分包
- [x] 1.2 新增 `components.json`（指向 `src/styles/theme.css`、`@/components/ui`、`@/lib/utils`）与 `src/lib/utils.ts`（导出 `cn` 函数并附简体中文注释），确认路径别名与 `tsconfig.json` 一致
- [ ] 1.3 更新 `vite.config.ts`，注册 `@tailwindcss/vite` 与 `@csstools/postcss-cascade-layers` PostCSS 降级插件并优化 `manualChunks` 避免 `radix-ui` 重复打包；运行 `pnpm build` 确认构建配置无报错
- [x] 1.4 重构 `src/styles/theme.css`：引入 `tailwindcss`、`tw-animate-css`、`@custom-variant dark`（绑定 `[data-theme="dark"]`），保留 `--nb-*` 纸墨 hex/rgba 变量并映射至 shadcn 语义 Token，保留 `.zt-md-editor` 容器覆写与 Sonner 底部键盘/安全区偏移变量；确认文件中未使用 `oklch()`

## 2. 按需落地 shadcn UI 原语与根层挂载

- [x] 2.1 在 `src/components/ui/` 创建基础原语：`button.tsx`、`input.tsx`、`badge.tsx`（统一从 `@/lib/utils` 导入 `cn`，并补充简体中文注释），确认支持纸墨极简风变体与 `focus-visible` 反馈
- [x] 2.2 在 `src/components/ui/` 创建浮层与菜单原语：`dialog.tsx`、`alert-dialog.tsx`、`sheet.tsx`、`dropdown-menu.tsx`、`context-menu.tsx`、`tooltip.tsx`（统一使用 `radix-ui` 命名空间导入，遮罩与悬停态使用 rgba / `--nb-*` 语义色以避免 `color-mix()`），确认各原语包含进出场动画且无 TypeScript 错误
- [ ] 2.3 在 `src/components/ui/` 创建 `sonner.tsx`（适配 Nibdown `resolvedTheme`、纸墨配色与底部安全区/键盘偏移），并更新 `src/App.tsx` 挂载 `<TooltipProvider>` 与 `<Toaster />`（同时移除对 `src/styles/layout.css` 的前置准备），确认 `pnpm typecheck` 通过

## 3. 迁移浮层对话框、移动端抽屉与通知队列

- [x] 3.1 改造 `src/pages/editor-workspace/hooks/useWorkspaceActions.ts`：移除 `notice` state 与 `noticeTimerRef`，将 `showNotice(text, isError)` 改为调用 `sonner` 的 `toast.error` / `toast`，确认连续触发多条提示时进入队列且不破坏既有调用方签名
- [x] 3.2 迁移 `src/components/FileActionDialog/index.tsx`：新建/重命名表单使用 `Dialog` + `Input`，删除确认使用 `AlertDialog`，`busy` 时拦截外部点击与 `Escape` 关闭且删除确认按钮阻止默认提前关闭，确认错误文案仍可于弹窗内展示
- [x] 3.3 迁移 `src/components/UnsavedDialog/index.tsx` 至 `AlertDialog`，保留「取消 / 放弃更改 / 保存并继续」操作与 `busy` 防误关逻辑，确认键盘焦点陷阱与 `Escape` 行为正常
- [x] 3.4 迁移 `src/components/MobileDrawer/index.tsx` 至 `Sheet`（`side="left"`，保留安全区适配），并将每个笔记项的重命名/删除操作收进单点 `...` `DropdownMenu`（点击操作后先关菜单/抽屉再开弹窗，避免 `pointer-events` 锁定残留），确认窄屏列表误触风险消除

## 4. 升级顶栏、目录树、文案与主页面

- [ ] 4.1 在 `src/i18n/messages.ts` 成对补充 `zh-CN` 与 `en-US` 新文案键（如 `moreActions`、`themeMenu`、`languageMenu` 及必要的快捷键提示文案），确认无缺失键且 `pnpm typecheck` 通过
- [x] 4.2 改造 `src/components/TopBar/index.tsx`：桌面端为图标按钮补充带平台快捷键提示（`⌘` / `Ctrl`）的 `Tooltip`，主题与语言切换升级为带当前选中态的 `DropdownMenuRadioGroup`；移动端保留核心入口并将导入、导出、主题、语言收纳至右上角溢出 `DropdownMenu`，使用映射表渲染选项避免重复分支
- [x] 4.3 改造 `src/components/SidebarTree/index.tsx`：为桌面端树节点添加右键 `ContextMenu` 与行尾 `...` `DropdownMenu`（文件夹支持新建笔记/新建文件夹/重命名/删除，文件支持重命名/删除），保持未打开工作区时的最近记录列表与单点切换行为，并确保从菜单打开弹窗后无点击锁死
- [x] 4.4 迁移 `src/components/SourceEditor/index.tsx` 与 `src/pages/editor-workspace/index.tsx` 的布局和空态样式至 Tailwind 工具类，移除对 `actions.notice` 旧 Toast 的渲染与 `src/styles/layout.css` 导入，并删除 `src/styles/layout.css` 文件

## 5. 验证与回归检查

- [ ] 5.1 运行 `pnpm typecheck`、`pnpm test` 和 `pnpm build`，确认全部通过且无新增编译警告或孤儿代码
- [ ] 5.2 检查 `dist/assets/*.css` 构建产物，确认无未展开的 `@layer ` 声明且不存在 `oklch(` 色彩函数，保障 macOS 11+ / iOS 14+ / Android API 24+ WebView 兼容性
- [ ] 5.3 在桌面端与窄屏移动端（360px 宽度）视口下手工核验关键闭环：主题/语言显式菜单直选与同步、`Tooltip` 快捷键提示、目录树右键/`...` 菜单触发新建/重命名/删除后无 `pointer-events` 锁定残留、忙态弹窗防误关、`MobileDrawer` 滑出与安全区避让、多条 `Sonner` Toast 队列显示，以及 `zt-react-milkdown` 富文本排版/工具栏/浮层未被 Tailwind Preflight 扭曲

## Workflow follow-up

- 变更完成并确认验收后，可使用 `/openspec-archive-change` 同步规格并归档 `adopt-shadcn-ui-shell`。
