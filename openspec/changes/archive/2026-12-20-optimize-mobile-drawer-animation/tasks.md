# Tasks

## 1. Sheet 专用 GPU 合成动画与移动端交互优化

- [x] 1.1 在 `src/styles/theme.css` 中新增 `nb-sheet-overlay-in/out` 与四向 `nb-sheet-in-*/out-*` 纯 GPU 合成关键帧（面板仅 `transform: translate3d(...)`，遮罩仅 `opacity`，统一 `240ms` 开 / `190ms` 关及缓动曲线，并补充 `prefers-reduced-motion: reduce` 降级）；验证关键帧定义不含 `filter:` 且不引用 `enter`/`exit`。
- [x] 1.2 更新 `src/components/ui/sheet.tsx`，改用 `nb-sheet-*` 动画类并移除多余的 `transition` / `ease-out` / `data-[state=*]:duration-*`，补充 `will-change` 与 `contain: layout paint style` 及移动端轻量阴影；验证 `SheetContent` 与 `SheetOverlay` 使用同步时长且脱离 `tw-animate-css` 的 `animate-in`/`animate-out`。
- [ ] 1.3 检查并微调 `src/components/MobileDrawer/index.tsx` 与 `src/components/MobileTabSwitcher/index.tsx`，在触摸移动端场景抑制不必要的自动聚焦抖动同时保留 `Escape` 关闭与焦点陷阱语义；验证 `MobileDrawer`/`MobileTabSwitcher` 交互与无障碍行为符合预期。

## 2. 构建期单次 CSS 层展平与编辑器覆写拆分

- [ ] 2.1 新建 `src/styles/editor-overrides.css`，迁出 `src/styles/theme.css` 中的 `.nb-editor-canvas .zt-md` 浅/深色覆写并移除不必要的 `:not(#\#)` 堆叠，在 `src/components/MarkdownEditorPane/index.tsx` 中紧跟 `zt-react-milkdown/style.css` 之后引入；验证浅/深主题下编辑器去边框、底色融合与纵向撑满表现正常。
- [ ] 2.2 重构 `vite.config.ts` 中的 `flattenCssLayersPlugin`，使其仅对仍含 `@layer` 的自身源码 CSS 执行单次展平并跳过已展平的第三方样式（如 `zt-react-milkdown/style.css`），并在 `generateBundle` 保留零残留 `@layer` 校验；验证生产构建产物无 `@layer` 且 `:not(#\#)` 总数与最大连续深度较 51,831 / 35 层基线大幅下降。

## 3. 工作区抽屉状态与编辑器重渲染隔离

- [ ] 3.1 下沉 `mobileDrawerOpen` 订阅（及 `mobileTabSwitcherOpen` 状态管理），避免 `EditorWorkspacePage`（`src/pages/editor-workspace/index.tsx`）因抽屉显隐切换而重渲染；验证切换抽屉时工作区主组件不触发全量重渲染。
- [ ] 3.2 对 `TopBar` 与 `MarkdownEditorPane` 应用 `React.memo` 并稳定传给 `MarkdownEditorPane` 的回调 props（`onChangePortable`、`onErrorNotice`、`onRecentInput`），编写或补充单测验证开关 `MobileDrawer` / `MobileTabSwitcher` 不触发 `TopBar` 与 `MarkdownEditorPane` 重渲染。

## 4. 集成校验与回归测试

- [ ] 4.1 执行类型检查、单元测试与前端生产构建，并运行构建产物 CSS 检查脚本验证：无残留 `@layer`、`Sheet` 动画脱离 `enter`/`exit` 与 `filter: blur(0)`、`:not(#\#)` 数量和嵌套深度明显回落。
- [ ] 4.2 在 Android 实机上复测 `MobileDrawer` 与 `MobileTabSwitcher` 开关动画流畅度（观察首帧停顿与滑行帧率），确认是否达到预期；若首帧仍明显卡顿，再单独评估常驻抽屉方案（方案 2）。

## Workflow follow-up

- 待 `zt-react-milkdown` 的 `isolate-package-css-animations` 发布后，按需升级依赖版本并复核双端 CSS 产物。
- 在满足评审要求后归档 `optimize-mobile-drawer-animation` 变更并同步规格。
