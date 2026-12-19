# Proposal

## Why

当前 Nibdown 采用的「纸墨暖白（`#faf9f6`）+ 深松绿（`#2f5e4e`）」配色、生硬直角分栏与双主题观感显得陈旧平淡，缺乏轻盈现代的日常笔记桌面质感。经 Impeccable 视觉探索与四套高保真效果图对比后，已选定全新主体视觉世界 **「晴空釉瓷工作室 · Glazed Ceramic Studio」**（记录于根目录 [DESIGN.md](../../../DESIGN.md) Seed 版及 [src-pages-editor-workspace-index-tsx.md](../../../.impeccable/surfaces/src-pages-editor-workspace-index-tsx.md)，已批准参考稿为 [model-pick.png](../../../.impeccable/mocks/decision/model-pick.png)），需要系统化重构界面壳体、双主题令牌与应用图标配色。

## What Changes

- **重构双主题设计令牌与材质层**：替换 `src/styles/theme.css` 中的旧版纸墨暖白/深松绿变量，落地「晴空釉瓷工作室」浅/深同构色板（浅色：淡雾蓝灰托盘 `#EEF2F7` + 瓷白浮页 `#FCFDFE` + 清亮钴蓝 `#2563EB` / 天蓝选中胶囊 `#E0ECFF`；深色：深岩托盘 `#0D1117` + 深釉浮页 `#151B25` + 冰钴蓝 `#60A5FA`），全量使用 `hex` / `rgba` 以兼容最低平台 WebView，并保持与 `zt-react-milkdown` 样式隔离。
- **重构桌面端「托盘 + 微抬浮页」壳体与移动端满幅布局**：桌面端改为外层淡雾/深岩托盘承托左侧可折叠导航与右侧带约 `10px` 边距、`14px` 圆角及极轻冷影的编辑浮页，顶部操作栏内嵌至浮页顶部并配备圆润药丸模式切换；移动端窄屏自动收起外层托盘边距与大圆角，满幅铺开编辑区并保留滑出抽屉、溢出菜单、安全区与软键盘避让。
- **升级导航、源码编辑器与基础 UI 原语**：`SidebarTree` 改为柔和天蓝圆角选中胶囊与真实工作区快捷操作（**不复刻**参考图中的占位 `Search notes...` 全局搜索框）；统一 `TopBar`、`MobileDrawer`、`SourceEditor` 及 `src/components/ui/*` 的圆角、冷调阴影与交互焦点态；同步更新带旧“纸墨”意象的空态文案（不改变既有 i18n key）。
- **同步重塑应用图标配色**：保留 `src-tauri/app-icon.svg` 的钢笔尖图形形态，更新为晴空釉瓷配色（晴空钴蓝/深岩釉瓷 + 瓷白笔尖），并重新生成 `src-tauri/app-icon.png` 及 `src-tauri/icons/*` 多分辨率图标集。
- **收口设计系统文档**：代码落地并通过视觉验收后，重新运行 `/impeccable document`，将 Seed `DESIGN.md` 升级为带真实代码 token frontmatter 的正式版并生成 `.impeccable/design.json`。

## Capabilities

### New Capabilities

（无新增独立能力）

### Modified Capabilities

- `app-foundation`: 桌面端布局从直角分栏升级为「外层托盘 + 左侧导航 + 右侧微抬圆角浮页与一体化顶栏」，移动端窄屏收起托盘边距满幅铺开并明确不引入未实现占位搜索控件；强化全量 `hex` / `rgba` 冷调轻影与最低 WebView 兼容要求，并同步应用图标配色。
- `theme-and-i18n`: 更新浅/深双主题视觉语义为「晴空釉瓷工作室」同构色板（浅色淡雾托盘 + 瓷白浮页 + 清亮钴蓝，深色深岩托盘 + 深釉浮页 + 冰钴蓝），保持 `light` / `dark` / `system` 持久化与编辑器无刷新同步行为不变。

## Impact

- **前端样式与组件**：`src/styles/theme.css`、`src/pages/editor-workspace/index.tsx`、`src/components/TopBar/index.tsx`、`src/components/SidebarTree/index.tsx`、`src/components/MobileDrawer/index.tsx`、`src/components/SourceEditor/index.tsx`、`src/components/ui/*`（按钮、输入框、徽标、对话框、下拉/右键菜单、Tooltip、抽屉、Toast）。
- **国际化文案**：`src/i18n/messages.ts`（仅调整带旧“纸墨”隐喻的空态文案，不改动键名与结构）。
- **图标资产**：`src-tauri/app-icon.svg`、`src-tauri/app-icon.png`、`src-tauri/icons/*`。
- **设计与文档**：完成后通过 `/impeccable document` 刷新根目录 `DESIGN.md` 并生成 `.impeccable/design.json`。
- **无破坏性变更**：不改动 Rust 后端逻辑、本地存储协议、Markdown 读写格式、`nibdown-file:` 协议或快捷键行为。
