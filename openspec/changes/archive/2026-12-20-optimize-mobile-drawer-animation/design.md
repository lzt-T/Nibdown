# Design

## Context

详见 [proposal.md](./proposal.md) 的背景说明。当前架构与约束如下：
- 移动端 `MobileDrawer`（`src/components/MobileDrawer/index.tsx`）和 `MobileTabSwitcher`（`src/components/MobileTabSwitcher/index.tsx`）均复用 `src/components/ui/sheet.tsx`（基于 Radix `Dialog`）。
- `src/styles/theme.css` 已将 `html, body, #root` 设为 `overflow: hidden`；滚动发生在编辑容器内部。
- `src/App.tsx` 先引入 `src/styles/theme.css`（含 Tailwind v4 与 `tw-animate-css`），`src/components/MarkdownEditorPane/index.tsx` 在其后引入已展平无 `@layer` 的 `zt-react-milkdown/style.css`。
- `vite.config.ts` 的 `flattenCssLayersPlugin` 在 `generateBundle` 阶段对合并后的整份 CSS 再次运行 `@csstools/postcss-cascade-layers`，同时 `theme.css` 第 235–287 行手写了 5 个 `:not(#\#)` 以覆写 `.zt-md`，两者叠加导致产物膨胀至 51,831 个 `:not(#\#)`（单条最高 35 层）。
- `EditorWorkspacePage`（`src/pages/editor-workspace/index.tsx`）直接订阅了 `mobileDrawerOpen` 并持有 `mobileTabSwitcherOpen` 状态，抽屉开关会触发整页及未 memo 隔离的 `TopBar`、`MarkdownEditorPane` 重渲染。

## Goals / Non-Goals

**Goals:**
- 按已确认的**方案 1**，保留 Radix `Sheet` 原语以完整维持焦点陷阱、`Escape` 关闭与无障碍语义，将抽屉与遮罩切换为纯 GPU 合成的 `transform` / `opacity` 专用动画，脱离 `tw-animate-css` 的 `enter`/`exit` 全局污染。
- 消除 `flattenCssLayersPlugin` 对已展平第三方 CSS 的二次层展开，把 `:not(#\#)` 数量压回正常量级，同时保证最终产物无残留 `@layer` 且兼容 macOS 11+ / Linux WebKitGTK 4.1+ / iOS 14+ / Android API 24+ WebView。
- 将抽屉与切换器可见性状态从 `EditorWorkspacePage` 隔离，消除抽屉开关时对 `TopBar` 与 `MarkdownEditorPane` 的同步重渲染。

**Non-Goals:**
- 本次不将 `MobileDrawer` 改造为常驻自定义 DOM 抽屉（方案 2 留作实机复测仍不达标时的后续演进）。
- 不修改桌面端 `SidebarTree` 或 `DocumentTabBar` 的交互布局。
- 不依赖 `zt-react-milkdown` 立即发版；本变更在当前 `^0.1.44` 下即可独立根治问题。

## Decisions

### 1. `Sheet` 改用独立命名的纯 GPU 合成 `@keyframes`
- **选择**：在 `src/styles/theme.css` 中新增 `nb-sheet-*` 命名空间关键帧（与 `tw-animate-css` 的 `enter`/`exit` 彻底解耦）：
  - 面板：`nb-sheet-in-left/right/top/bottom` 与 `nb-sheet-out-left/right/top/bottom`，仅使用 `transform: translate3d(...)`（不叠加 `opacity` 过渡与 `filter`，避免整屏高抽屉离屏合成）；
  - 遮罩：`nb-sheet-overlay-in` / `nb-sheet-overlay-out`，仅使用 `opacity`；
  - 统一时序：打开 `240ms cubic-bezier(0.22, 1, 0.36, 1)`，关闭 `190ms cubic-bezier(0.4, 0, 1, 1)`，面板与遮罩时长完全同步；
  - 在 `src/components/ui/sheet.tsx` 中移除多余的 `transition` / `ease-out` / `data-[state=*]:duration-*` 类，补充 `will-change: transform`（遮罩 `will-change: opacity`）与 `contain: layout paint style`；移动端面板使用更轻量的单层阴影（降低模糊半径与合成面积）；
  - 在 `prefers-reduced-motion: reduce` 下收敛动画时长；
  - 在 `MobileDrawer`（触摸移动端场景）对 `onOpenAutoFocus` / `onCloseAutoFocus` 谨慎避免触发软键盘或不必要的滚动跳动，同时保留 `Escape` 关闭与键盘可访问性。
- **备选方案**：改为常驻 DOM 抽屉（方案 2）——暂不采用，因为方案 1 保留现有 shadcn `Sheet` 统一原语与无障碍契约，改动更收敛；待实测帧率验证后再决定是否升级。

### 2. CSS 单次 `@layer` 展平与编辑器覆写拆分
- **选择**：
  - 将 `src/styles/theme.css` 第 234–287 行的 `.nb-editor-canvas .zt-md` 覆写拆出至独立未分层文件 `src/styles/editor-overrides.css`，并在 `src/components/MarkdownEditorPane/index.tsx` 中紧跟 `import 'zt-react-milkdown/style.css'` 之后导入（去掉多余的 5 层 `:not(#\#)` hack，依靠导入顺序与 `.nb-editor-canvas` 祖先选择器自然覆盖）。
  - 重构 `vite.config.ts` 的 `flattenCssLayersPlugin`：不再在 `generateBundle` 对全量合并 CSS 无差别运行 `postcss-cascade-layers`，而是改为按 CSS 模块在 `transform`（或仅针对含 `@layer` 的自身源码 CSS，例如 `theme.css` 经 Tailwind 处理后的结果）执行一次层展开，明确跳过 `node_modules/zt-react-milkdown` 等已展平无 `@layer` 的第三方 CSS；同时在 `generateBundle` 保留轻量校验断言，确认最终 CSS 资产不含残留 `@layer`。
- **备选方案**：直接关闭 `flattenCssLayersPlugin`——放弃，因为 Nibdown 最低支持目标包含 macOS 11 / iOS 14 WebKit，不支持原生 `@layer` 语法。
- **约束注意**：拆分 `editor-overrides.css` 时需确保 `.nb-editor-canvas .zt-md` 仍能准确覆盖 `zt-react-milkdown` 在浅/深色主题下的 `--zt-*` 变量与边框/底色；必要时在测试构建产物后实测选择器优先级。

### 3. 隔离抽屉状态订阅与编辑器重渲染
- **选择**：
  - 将 `mobileDrawerOpen` 的 store 订阅下沉至 `MobileDrawer` 自身（或独立薄壳组件 `MobileDrawerHost`）及 `TopBar` 的切换按钮中（或将开关动作改为稳定 `useCallback` 读取 `useWorkspaceStore.getState()`），使 `EditorWorkspacePage` 不再因 `mobileDrawerOpen` 变化而重渲染。
  - 将 `mobileTabSwitcherOpen` 的状态与 `MobileTabSwitcher` / 触发入口收拢到独立局部控制（或通过轻量状态隔离），避免打开底部标签切换器时触发编辑区重渲染。
  - 对 `MarkdownEditorPane` 与 `TopBar` 应用 `React.memo`，并稳定 `EditorWorkspacePage` 传给 `MarkdownEditorPane` 的内联回调（`onChangePortable`、`onErrorNotice`、`onRecentInput`），确保抽屉开关与无关外壳状态变更时编辑器不重新渲染。
- **备选方案**：仅给 `MarkdownEditorPane` 加 `memo` 但不移动 `mobileDrawerOpen` 订阅——放弃，因为 `EditorWorkspacePage` 仍会重执行 `useMemo`/hook、重渲染 `TopBar` 与 JSX 树，且内联回调会直接击穿 `memo`。

## Risks / Trade-offs

- **[Risk] Vite 打包下 Tailwind v4 `@tailwindcss/vite` 插件产出 `@layer` 的时机可能发生在 `transform` 之后** → Mitigation：实施时先核实 `@tailwindcss/vite` 与 `flattenCssLayersPlugin` 的钩子执行顺序（可通过 `enforce: 'post'` + 模块 ID 过滤或在构建阶段对单文件处理验证）；若 Tailwind 仅在最终阶段注入 `@layer`，则采用“分离第三方 CSS chunk 或仅针对非 `zt-react-milkdown` CSS asset 展平”的等价隔离方案，确保最终产物零 `@layer` 且无二次加权。
- **[Risk] 移除 `theme.css` 中 `:not(#\#)` 后 `.zt-md` 覆写优先级可能低于 `zt-react-milkdown` 自带的 `.zt-md` 或 KaTeX 规则** → Mitigation：确保 `editor-overrides.css` 在 `zt-react-milkdown/style.css` 之后导入，并实测浅/深主题背景色、边框去除与纵向撑满效果；若库产物自身仍含少量 `:not(#\#)`，仅为确有冲突的那几条保留最小必要权重。
- **[Risk] `MobileDrawer` 禁用移动端 `onOpenAutoFocus` 后可能影响键盘用户的焦点进入行为** → Mitigation：仅在粗指针/触摸交互（或按场景判断是否 `pointer: coarse`）下跳过默认自动聚焦至内部滚动/按钮元素，同时确保焦点仍落在抽屉容器内（支持 `Escape` 关闭与 Tab 焦点陷阱）。
- **[Risk] 方案 1 仍依赖 Radix `Dialog` 按需挂载与 `react-remove-scroll` 锁滚，极端长文档在低端 Android 上首帧可能仍有少量耗时** → Mitigation：先以本次优化后实机录屏帧率为验收基线；若首帧仍明显卡顿，再单独评估常驻抽屉方案（方案 2）。
