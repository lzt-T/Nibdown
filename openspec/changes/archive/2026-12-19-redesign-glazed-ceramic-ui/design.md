# Design

## Context

动机与范围见 [proposal.md](./proposal.md)。当前 Nibdown 壳体存在以下现状与约束：

- `src/styles/theme.css` 定义了 `--nb-*` 语义变量和 shadcn/ui 映射层（全量 `hex` / `rgba`），但色值仍为旧版暖黄纸墨与深松绿；阴影命名为 `--shadow-paper-sm` / `--shadow-paper-md`，被 `TopBar`、`button.tsx`、`dialog.tsx`、`alert-dialog.tsx`、`dropdown-menu.tsx`、`context-menu.tsx`、`tooltip.tsx`、`sheet.tsx` 与 `sonner.tsx` 引用。
- `src/pages/editor-workspace/index.tsx` 当前为外层垂直 flex（`TopBar` 置顶横跨全宽，下方为 `SidebarTree` + `main` 直角分栏）。
- `PRODUCT.md`、[DESIGN.md](../../../DESIGN.md)（Seed 版）与 [src-pages-editor-workspace-index-tsx.md](../../../.impeccable/surfaces/src-pages-editor-workspace-index-tsx.md) 已锁定「晴空釉瓷工作室 · Glazed Ceramic Studio」方向与批准参考稿 [model-pick.png](../../../.impeccable/mocks/decision/model-pick.png)。
- 必须维持最低 WebView 兼容（macOS 11+、Linux WebKitGTK 4.1+、iOS 14+、Android API 24+）、壳体与 `zt-react-milkdown` 样式隔离以及双语（`zh-CN` / `en-US`）同步。

## Goals / Non-Goals

**Goals:**
- 将浅色与深色双主题完整重构为「晴空釉瓷工作室」同构色板（淡雾托盘 + 瓷白浮页 / 深岩托盘 + 深釉浮页 + 单钴蓝主色），消除旧版暖黄纸色与深松绿残留。
- 桌面端落地「外层托盘 + 左侧柔边导航 + 右侧 10px 留白与 14px 圆角微抬浮页 + 浮页一体化顶栏与圆润药丸模式切换」。
- 移动端窄屏自动收起外层托盘边距与大圆角，满幅铺开编辑区，保持安全区与软键盘避让。
- 同步更新 `src-tauri/app-icon.svg` 及派生图标集配色，保留钢笔尖形态。
- 代码落地验收后通过 `/impeccable document` 将 Seed `DESIGN.md` 升级为正式 token 文档并生成 `.impeccable/design.json`。

**Non-Goals:**
- 不新增全局笔记搜索能力，严禁复刻参考稿中的 `Search notes...` 占位输入框。
- 不修改 Rust 后端、文件存储逻辑、图片协议、状态管理或键盘快捷键绑定。
- 不引入新的前端 UI 依赖库或外部在线字体加载。

## Decisions

1. **语义 Token 扩充与冷影平滑升级**
   - 在 `src/styles/theme.css` 保留 `--nb-*` 与 shadcn/ui 变量映射骨架，增补 `--nb-bg-tray`、`--nb-bg-sheet`、`--nb-shadow-sheet`、`--nb-shadow-popover`、`--nb-radius-sheet`（`14px`）与药丸/胶囊半径语义。
   - 将旧的 `--shadow-paper-sm` / `--shadow-paper-md` 替换为偏冷、极轻弥散的釉瓷阴影 token（如 `--shadow-glaze-sm` / `--shadow-glaze-md` / `--shadow-sheet`），同步更新 `src/components/ui/*` 与 `TopBar` 的类名引用；全部色值保持 `hex` / `rgba`，不使用 `oklch()`。
   - *备选方案*：继续保留 `shadow-paper-*` 仅改值——否决，命名仍残留旧“纸墨”隐喻，不利于后续维护与 `/impeccable document` 抽取。

2. **桌面端托盘 + 浮页布局重组**
   - 在 `EditorWorkspacePage` 中，桌面端外层容器底色改为 `bg-tray`（`#EEF2F7` / `#0D1117`）并采用水平 flex：左侧放置 `SidebarTree`（无硬朗右边框，融入托盘底色，顶部显示工作区名称与真实的新建笔记/文件夹按钮，底部保留无工作区时的最近记录，当前文件使用柔和天蓝圆角胶囊 `#E0ECFF` / `rgba(96, 165, 250, 0.16)`）；右侧以 `p-[10px]`（或 `py-2.5 pr-2.5 pl-0`，收起侧栏时自动补齐 `pl-2.5`）托起一个 `rounded-[14px] border border-border bg-sheet shadow-sheet overflow-hidden flex flex-col` 的浮页容器。
   - `<TopBar>` 在桌面端内嵌于右侧浮页容器顶部，确保文档打开态与空态都能稳定提供侧栏切换、打开文件夹/文件、新建、文档名/路径提示与未保存点、居中圆润药丸模式切换、主题/语言及钴蓝保存主钮；收起侧栏时，浮页平滑延展占满托盘宽度。
   - 移动端（`isMobile === true`）外层容器去掉托盘边距与 `rounded-[14px]` / 浮页外边框，`TopBar` 与编辑区满幅贴边铺开，保持原有 `MobileDrawer` 滑出导航、`Sheet`、`safe-area-inset-*` 与 `--nb-viewport-height` / `--nb-keyboard-offset` 避让行为不变。
   - *备选方案*：保留 `TopBar` 横跨外层全宽——否决，与批准参考稿 [model-pick.png](../../../.impeccable/mocks/decision/model-pick.png) 中「托盘托起完整浮页单页」的核心空间感不一致。

3. **基础 UI 原语与空态文案同步**
   - 统一 `button.tsx`、`input.tsx`、`badge.tsx`、`dialog.tsx`、`alert-dialog.tsx`、`dropdown-menu.tsx`、`context-menu.tsx`、`tooltip.tsx`、`sheet.tsx` 与 `sonner.tsx` 的圆角梯度（浮页/弹窗 `14px`、菜单/源码卡/Toast `10px`、按钮/输入框/目录胶囊 `8px`、模式切换/徽标 `9999px`）与钴蓝聚焦环。
   - `SourceEditor` 融入浮页表面（轻柔内边框与纯白/深釉微抬底色，保留 `820px` 居中阅读宽度）。
   - `src/i18n/messages.ts` 仅替换带旧“纸墨”隐喻的 `emptyDocumentTitle`（当前中文为“纸墨之间，专注落笔”），保持所有 i18n key 与双语结构不变。

4. **Milkdown 编辑器无缝融合与隔离**
   - 保持 `.nb-editor-canvas .zt-md-editor { border: none; background: transparent; }`，不重写编辑器内部选择器，确保正文、代码块、表格、Slash 菜单与浮层工具栏在浅色 `#FCFDFE` 与深色 `#151B25` 浮页上均保持良好可读性与隔离性。

5. **应用图标配色同步**
   - 保留 `src-tauri/app-icon.svg` 的钢笔尖图形路径与几何比例，将底色与前景调整为晴空钴蓝（如 `#2563EB`）与瓷白（`#FCFDFE`）配色；随后使用项目已有的 Tauri CLI 图标生成能力（如 `pnpm tauri icon src-tauri/app-icon.svg`）或等效本地转换方式刷新 `src-tauri/app-icon.png` 与 `src-tauri/icons/*` 全套平台图标（实施阶段执行并核对差异）。

6. **设计系统收口闭环**
   - 完成实现与双主题/双端视觉验收后，运行 `/impeccable document` 扫描新代码，将 Seed `DESIGN.md` 升级为带真实 YAML frontmatter token 的正式版并生成 `.impeccable/design.json` sidecar。

## Risks / Trade-offs

- **桌面端窄窗口顶栏拥挤风险**：将 `TopBar` 内嵌进右侧浮页后，当窗口宽度较窄且侧栏展开时，浮页宽度会减少 `256px`。→ 通过合理控制顶栏左右控件间距、路径/文件名 `truncate` 截断与精简图标标签，确保在桌面常见宽度下不换行不溢出。
- **深色模式与 `zt-react-milkdown` 对比度风险**：深釉浮页 `#151B25` 与编辑器自带暗色主题底色/代码块可能存在细微色差。→ 实测深浅双主题下的代码块、表格、引用与选区工具栏，必要时仅做最小化的透明底融合，不侵入破坏组件样式。
- **浮页圆角与内部滚动裁切风险**：浮页容器使用 `overflow-hidden` 时，内部下拉菜单/Tooltip/ContextMenu 必须走 Portal（现有 Radix UI 原语已使用 Portal），确认不会被裁切。
- **图标批量刷新范围**：重新生成 Tauri 图标集会产生多个二进制 PNG/ICO/ICNS 变更，实施前确认底稿 SVG 与生成结果清晰无锯齿。
