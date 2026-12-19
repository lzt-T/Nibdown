# Tasks

## 1. 主题令牌与基础样式重构

- [x] 1.1 重构 `src/styles/theme.css` 浅色/深色双主题语义变量为「晴空釉瓷工作室」同构色板（淡雾托盘 `#EEF2F7` + 瓷白浮页 `#FCFDFE` + 清亮钴蓝 `#2563EB` / 天蓝胶囊 `#E0ECFF`；深岩托盘 `#0D1117` + 深釉浮页 `#151B25` + 冰钴蓝 `#60A5FA`），增补托盘/浮页背景与圆角变量，并将旧 `--shadow-paper-*` 升级为冷调釉瓷阴影令牌（如 `--shadow-glaze-sm` / `--shadow-glaze-md` / `--shadow-sheet`）；验证文件内不含旧暖黄纸色 `#faf9f6`/`#f3f1ec`、深松绿 `#2f5e4e` 或 `oklch()` 函数，且 `.nb-editor-canvas .zt-md-editor` 保持透明无边框隔离。

## 2. 基础 UI 原语视觉统一

- [x] 2.1 更新 `src/components/ui/button.tsx`、`src/components/ui/input.tsx` 与 `src/components/ui/badge.tsx` 的圆角梯度（按钮/输入框 `8px`、徽标 `9999px`）、冷调阴影类名、悬停态与钴蓝聚焦环；验证所有交互状态（hover / active / focus-visible / disabled）引用新令牌且无旧 `shadow-paper-*` 残留。
- [x] 2.2 更新 `src/components/ui/dialog.tsx`、`src/components/ui/alert-dialog.tsx`、`src/components/ui/dropdown-menu.tsx`、`src/components/ui/context-menu.tsx`、`src/components/ui/tooltip.tsx`、`src/components/ui/sheet.tsx` 与 `src/components/ui/sonner.tsx` 的圆角梯度（弹窗 `14px`、菜单/Toast `10px`）、冷调浮层阴影与单选选中态；验证代码库内不再残留任何 `shadow-paper-*` 引用。

## 3. 桌面端「托盘 + 浮页」与移动端满幅壳体重构

- [x] 3.1 重构 `src/pages/editor-workspace/index.tsx` 与 `src/components/TopBar/index.tsx`：桌面端改为外层淡雾/深岩托盘承载左侧可折叠导航与右侧四周留出约 `10px` 边距、`14px` 圆角及极轻冷影的微抬浮页，将 `TopBar` 内嵌至浮页顶部并将 `阅读写作 | 源码` 改为圆润药丸分段切换；移动端（`isMobile`）自动收起外层托盘边距与大圆角满幅展开；验证桌面端打开文档态、空态、收起侧栏态及移动端安全区/软键盘避让逻辑均完整保留且不出现横向溢出。
- [x] 3.2 更新 `src/components/SidebarTree/index.tsx`、`src/components/MobileDrawer/index.tsx` 与 `src/components/SourceEditor/index.tsx`：侧栏融入托盘底色（弱化硬边框），当前激活文件改为柔和天蓝圆角胶囊（不虚设参考图中的 `Search notes...` 全局搜索框），`SourceEditor` 卡片适配瓷白/深釉浮页层次并保持 `820px` 最大行宽；同步替换 `src/i18n/messages.ts` 中带旧“纸墨”隐喻的 `emptyDocumentTitle` 文案；验证双语 key 结构不变且所有真实文件操作入口齐全。

## 4. 应用图标配色同步

- [x] 4.1 更新 `src-tauri/app-icon.svg` 配色为晴空釉瓷方案（保留原有钢笔尖图形路径与比例，底色与笔尖切换为晴空钴蓝/深岩釉瓷与瓷白），并同步重新生成 `src-tauri/app-icon.png` 及 `src-tauri/icons/*` 多分辨率平台图标；验证生成后的 SVG 与图标文件尺寸齐全、清晰无锯齿。

## 5. 集成验证与设计系统收口

- [x] 5.1 运行前端类型检查、单元测试与构建（确认与项目包管理器 `pnpm` 一致：`pnpm typecheck`、`pnpm test`、`pnpm build`），验证零类型错误、测试全绿且构建成功。
- [x] 5.2 在桌面与移动视口下逐项核验浅色/深色双主题、`zh-CN`/`en-US` 双语、WYSIWYG/源码切换、空态与打开文档态、弹出菜单不裁切及 `zt-react-milkdown` 样式无畸变（重点检查深釉浮页 `#151B25` 下编辑器正文、代码块与表格对比度）。
- [x] 5.3 视觉实现验收通过后，重新运行 `/impeccable document` 扫描新代码，将根目录 `DESIGN.md` 从 Seed 版升级为含真实 YAML frontmatter token 的正式版并生成 `.impeccable/design.json` sidecar；验证 `impeccable context` 正常识别新文件。

## Workflow follow-up

- 实现并验收完成后，执行 `/openspec-archive-change`（同步 delta specs 至 `openspec/specs/` 后归档 `redesign-glazed-ceramic-ui`）。
- 核对归档后的 `openspec/specs/app-foundation/spec.md` 与 `openspec/specs/theme-and-i18n/spec.md` 内容完整无误。
