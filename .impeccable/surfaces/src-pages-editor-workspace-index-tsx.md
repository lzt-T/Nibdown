---
version: 1
slug: "src-pages-editor-workspace-index-tsx"
primary_target: "src/pages/editor-workspace/index.tsx"
related_targets: ["src/styles/theme.css","src/components/TopBar/index.tsx","src/components/SidebarTree/index.tsx","src/components/MobileDrawer/index.tsx","src-tauri/app-icon.svg"]
---

# Surface Brief: Editor Workspace

- **Scope**: Nibdown 主编辑工作区壳体与双主题体系（`src/pages/editor-workspace/index.tsx`、`src/styles/theme.css`、`src/components/TopBar/`、`src/components/SidebarTree/`、`src/components/MobileDrawer/` 及同步焕新配色的 `src-tauri/app-icon.svg`）
- **Visitor Mode**: Operate
- **Approved Visual Reference**: `.impeccable/mocks/decision/model-pick.png`（参考其托盘 + 瓷白浮页、配色、圆角胶囊与排版气质；**严禁复刻图中虚设的 `Search notes...` 全局搜索框**，以真实工作区操作代替）
- **Audience & Job**: 开发者/技术写作者、轻量长文写作者与跨端个人笔记用户，高频在本地文件夹浏览与 Markdown 所见即所得/源码写作间切换，追求轻盈舒适的日常笔记感与现代桌面软件精致度。
- **Constraints**: 严格本地优先与零锁定；复用 `zt-react-milkdown` 且保持样式隔离；全 `hex`/`rgba` 兼容最低平台 WebView；中英双语同步；桌面端保留托盘与圆角浮页，移动端窄屏收起托盘边距满幅铺开；深色模式延续「深岩托盘 + 深釉浮页」；允许同步调整钢笔尖图标配色。
- **Memorable Moment**: 桌面端淡雾蓝灰托盘托起微抬圆角瓷白写作浮页，配合柔和天蓝目录选中胶囊与浮页顶栏圆润药丸模式切换。

## Direction contract

- **THESIS**: 以「晴空釉瓷工作室（Glazed Ceramic Studio）」彻底替代旧版复古暖黄纸墨与生硬分栏，用淡雾托盘承托微抬瓷白浮页的现代轻盈空间，让日常文件浏览与长文 Markdown 写作同样舒适精致。
- **OWN-WORLD**: 浅色采用淡雾蓝灰托盘 `#EEF2F7` + 瓷白圆角浮页 `#FCFDFE`（`14px` 圆角、极轻冷影）+ 深墨 `#111827` + 清亮钴蓝 `#2563EB` 与柔和天蓝胶囊 `#E0ECFF`；深色延续深岩托盘 `#0D1117` + 深釉浮页 `#151B25` + 霜白 `#F1F5F9` + 冰钴蓝 `#60A5FA`；移动端自动收起外层托盘边距满幅展开。
- **STORY**: 打开应用即可在零压迫感的清爽工作台中浏览本地 Markdown 目录树、快速新建或打开文件、在浮页内无损切换阅读写作与源码模式、清晰感知保存与只读状态并放心执行原子落盘。
- **FIRST VIEWPORT**: 桌面端外层淡雾托盘左侧展示 `256px` 柔边工作区导航（工作区名、快捷新建/打开按钮、带天蓝选中胶囊的目录树，无假搜索框）；右侧四周留出约 `10px` 边距托起 `14px` 圆角瓷白浮页，浮页顶部集成轻盈操作栏（侧栏开关、文档名与路径提示、居中圆润药丸 `阅读写作 | 源码` 切换、主题/语言及钴蓝保存按钮），正文区居中以 `820px` 舒适行宽展示文档内容或轻盈空态引导。
- **FORM**: Glazed Ceramic Studio（grounded candidate 1 / `pick`），`seed:a0a7378e394cc710`。
- **FINISH**: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
