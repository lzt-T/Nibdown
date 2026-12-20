# Design

## Context

问题动机与根因见 `proposal.md` - Why。补充两项约束：

- **WebView 兼容性**：目标平台覆盖 macOS 11+、Linux WebKitGTK 4.1+、iOS 14+、Android API 24+（见 `app-foundation` 规格），因此布局降级不能依赖 CSS `@container` 查询，需使用 `matchMedia` 与 `ResizeObserver`（均受上述最低版本支持，且需对测试/极端环境做好无 `ResizeObserver` 回退）。
- **现有架构契约**：
  - `workspaceStore.sidebarOpen` 同时驱动桌面端侧边栏展开态，以及 `MarkdownEditorPane`、`SourceEditor` 中的 `outlineVisible` Scroll-Spy 订阅；
  - `src/components/ui/sheet.tsx` 已封装基于 Radix `Dialog` 的纯 GPU 合成动画左滑抽屉；
  - `zt-react-milkdown` 自身在 `@media (width <= 767px)` 已有移动触控/间距断点，`src/styles/editor-overrides.css` 同样沿用 `767px` 阈值。

## Goals / Non-Goals

**Goals:**
- 在桌面端任意允许宽度（`>= 480px`）及侧边栏展开/收起任意组合下，确保 `TopBar` 所有可见控件绝不重叠、绝不裁切。
- 在 `< 768px` 桌面窄窗下保持完整桌面能力（文件夹树、右键菜单、文档标签栏、键盘快捷键），并通过浮层抽屉和收紧留白保障阅读与编辑宽度。
- 复用现有 `Sheet`、`DropdownMenu`、`workspaceStore.sidebarOpen` 与 `767px` 断点约定，最小化改动范围。

**Non-Goals:**
- 不修改移动平台（Android / iOS）的 `isMobile` 布局、安全区、底部切换器或 `MobileDrawer`。
- 不在桌面窄窗下将 `isMobile` 改为 `true`。
- 不重构 `DocumentTabBar` 的交互模型（侧边栏改为浮层抽屉后，标签栏自动获得完整窗口宽度，沿用现有横向滚动与溢出列表）。

## Decisions

### 1. 桌面窄窗断点与平台检测解耦
- 新增 `src/hooks/useDesktopNarrowViewport.ts`，使用 `window.matchMedia('(max-width: 767px)')` 监听视口变化并返回布尔值 `isNarrowDesktop`；当 `isMobile === true` 时直接返回 `false` 并跳过监听。
- 保持 `src-tauri/src/commands/workspace.rs` 的 `is_mobile` 语义不变（仅绑定 Android/iOS 编译目标）。
- **备选方案**：直接根据窗口宽度切换 `isMobile`。*未采用*，因为这会导致桌面端拉窄窗口时丢失文件夹树、右键菜单、多标签栏和桌面快捷键。

### 2. 桌面窄窗侧边栏浮层抽屉化与状态迁移
- 复用 `workspaceStore.sidebarOpen` 作为桌面端侧栏可见性的唯一真值（无论宽屏内联还是窄屏浮层），使 `MarkdownEditorPane`、`SourceEditor` 的 `outlineVisible` 订阅以及 `Ctrl+Shift+O` 大纲快捷键无需额外改动即可继续联动。
- 在 `EditorWorkspacePage` 中维护一个 `wasSidebarOpenBeforeNarrowRef`：
  - 宽屏 -> 窄屏（跨过 `768px`）时，记录当前 `sidebarOpen` 值，并将 `sidebarOpen` 置为 `false`（自动收起，避免编辑区被突然压扁）；
  - 窄屏 -> 宽屏时，按 `wasSidebarOpenBeforeNarrowRef.current` 恢复之前的宽屏展开偏好（初始若即处于窄屏启动，宽屏恢复默认回退为 `true`）。
- 在 `SidebarTree` 中增加可选属性 `overlay?: boolean`（及 `onCloseOverlay?: () => void`）：
  - `overlay` 为 `false`/未传时：保持现有内联 `<aside>` 行为不变；
  - `overlay` 为 `true` 时：将同一份侧边栏内容（`Files | Outline` 分段切换、工作区工具栏、完整文件树与右键菜单、大纲列表）渲染在现有 `Sheet` / `SheetContent`（`side="left"`，`w-[min(82vw,280px)]`）中，通过 `open={!collapsed}` 控制开闭，并提供遮罩点击、`Escape` 键以及选中文件/大纲标题后自动关闭的能力。
  - 在窄窗浮层内触发「新建笔记 / 新建文件夹 / 重命名 / 删除」等会弹出 `FileActionDialog` 的操作时，先关闭浮层抽屉并用 `window.setTimeout(..., 0)` 延后打开弹窗（沿用 `MobileDrawer` 的 `openActionAfterClose` 模式），规避 Radix 嵌套 Overlay 导致的 `pointer-events` 锁定残留。
  - 窄窗模式下，编辑器右侧托盘容器使用统一 `p-2.5` 内边距（不再因侧边栏占位移除左内边距）。
- **备选方案**：在桌面窄窗复用 `MobileDrawer`。*未采用*，`MobileDrawer` 会扁平化目录树并展示移动端导入/导出按钮，缺失桌面文件夹工作区与右键菜单能力。

### 3. `TopBar` 基于自身宽度的三级自适应降级
- 在桌面端 `TopBar` 使用 `ResizeObserver` 监听 `<header>` 实际渲染宽度（因为浮页宽度同时受窗口宽度和宽屏侧栏开关影响，例如 `820px` 宽窗开着侧栏时浮页仅 `~554px`），并按以下三档映射为 `density: 'wide' | 'medium' | 'compact'`（仅在档位字符串变化时 `setState`，避免拖拽过程中高频重渲染）：
  - **`wide`（`>= 620px`）**：保持现有 `grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-3 px-3`，模式切换器严格居中，展示 `docParentLabel` 与完整控件；
  - **`medium`（`440px–619px`）**：切换为 `flex items-center justify-between gap-2 px-2.5`，隐藏次要的 `docParentLabel`（保留 `readOnly` 徽标与全部主图标/文字按钮），左侧与右侧按实际内容宽度分配空间，不强行对称挤压；
  - **`compact`（`< 440px`）**：使用 `flex items-center justify-between gap-1.5 px-2`，将次要操作（打开文件夹、打开文件、新建笔记、主题切换单选子菜单）收纳进 `···` 溢出 `DropdownMenu`；`SaveControl` 通过新增 `compact?: boolean` 属性渲染为仅图标的紧凑形态（保留保存/重试/自动保存下拉菜单及状态语义）；主栏仅保留 `[侧栏切换]`、`[阅读写作 | 源码]`、`[紧凑保存]`、`[···]`、`[设置]`（保留未读更新角标）。
- 当运行环境缺少 `ResizeObserver` 时，默认回退为 `'wide'`。
- **备选方案**：使用 CSS `@container` 查询。*未采用*，最低目标 WebView（如 macOS 11 Safari 14、WebKitGTK 4.1 旧版环境）不支持稳定容器查询。

### 4. 桌面窄窗编辑器留白收紧
- `MarkdownEditorPane`：非 `isMobile` 分支将滚动容器 `px-8 pt-6` 改为 `px-3.5 pt-3 md:px-8 md:pt-6`，在 `< 768px` 时立即释放 `36px` 水平可用宽度。
- `SourceEditor/theme.ts`：非 `isMobile` 分支保留现有桌面默认 padding，并在主题样式对象中增加 `@media (max-width: 767px)` 规则将 `.cm-content` 的 `padding` 收紧为 `12px 14px 40px`、`.cm-gutters` 的 `paddingTop`/`paddingBottom` 同步为 `12px`/`40px`。通过 CSS 媒体查询生效，避免窗口拖拽跨断点时重建或重配 CodeMirror `Compartment`。

### 5. 桌面窗口最小宽度
- 将 `src-tauri/tauri.conf.json` 中 `app.windows[0].minWidth` 从 `360` 调整为 `480`，`minHeight` 维持 `540`。

## Risks / Trade-offs

- **嵌套 Radix Overlay 锁死风险** → 在窄窗 `SidebarTree` 浮层抽屉内触发文件操作弹窗或菜单时，统一先关闭抽屉并延后一帧（`setTimeout(..., 0)`）开启弹窗；在 `SidebarTree` 的 `TreeNodeRow` 中已对菜单后开弹窗做过延迟，浮层模式下避免重复叠加或遗漏关闭抽屉。
- **浮层抽屉打开时切换大纲/文件引发高度或焦点闪烁** → `SheetContent` 沿用现有纯 `transform`/`opacity` 关键帧动画，并在浮层标题区域补齐无障碍 `SheetTitle`（可使用 `sr-only`），保持焦点陷阱与 `Escape` 关闭行为一致。
- **`ResizeObserver` 初始帧默认档位闪烁风险** → 在 `useLayoutEffect` 中同步读取一次 `header.getBoundingClientRect().width` 确定初始档位，再挂接 `ResizeObserver` 持续监听。
- **极窄浮页（如 `480px` 宽窗 + `compact` 顶栏）的水平预算核算** → 扣除托盘 `p-2.5` 左右共 `20px` 与边框 `2px` 后，`<header>` 可用宽约 `458px`；即便考虑边框、滚动条及 `medium` 下限 `440px`：
  - `compact` 控件总宽估测：`px-2`(16) + 侧栏(28) + 模式切换(~106–130) + 紧凑保存(28–56) + 更多(28) + 设置(28) + 间距(~24) ≈ `258px–310px`，在 `440px` 以下（包括 `458px` 附近边缘宽度）余量充裕。
  - 若在 `medium` 下限 `440px` 处英文文案略宽，验证时重点检查 `en-US` 与 `zh-CN` 两种语言在 `440px`、`480px`、`620px` 临界宽度下是否均无重叠。
