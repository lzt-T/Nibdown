# Tasks

## 1. 开发环境与开源工程基础准备

- [x] 1.1 检查并安装 Rust 工具链（`rustup`、`rustc`、`cargo`）、Windows MSVC C++ 构建工具及 Android NDK/编译目标，执行 `rustc --version` 与 `cargo --version` 验证可用
- [x] 1.2 初始化开源基础文件（`LICENSE`、`README.md`、`.gitignore`），确保忽略 `node_modules/`、`dist/`、`src-tauri/target/` 及本地密钥配置，并通过 `git status` 检查工作区干净可控

## 2. Tauri 2.0 四端工程骨架与安全边界搭建

- [x] 2.1 使用 `pnpm` 初始化 React 18+ + TypeScript + Vite 前端工程，安装 `zt-react-milkdown`、`@tauri-apps/api` 及官方 dialog/fs 插件并配置 `tsconfig.json` 与 `vite.config.ts` 中的 `@/` 路径别名，执行 `pnpm typecheck` 与 `pnpm build` 验证通过
- [x] 2.2 初始化 `src-tauri/` Tauri 2.0 工程结构（`Cargo.toml`、`tauri.conf.json`、`lib.rs`、`main.rs`），配置最小权限 Capabilities（仅放开显式所需的对话与窗口/存储权限）并完成 `cargo check` 编译验证
- [x] 2.3 初始化移动端工程配置（运行 `pnpm tauri android init` 生成 Android 工程，并补全 iOS/macOS 标识与最小权限清单），验证 Android Debug 工程可识别且桌面端 `pnpm tauri dev` 可正常启动空壳窗口

## 3. Rust 后端核心模块实现

- [x] 3.1 实现 `error.rs` 统一错误枚举与 `state.rs` 授权目录状态管理（维护当前工作区根目录、活动单文件目录与移动端文档目录），通过 `cargo test` 验证状态更新与授权范围判定单元测试
- [x] 3.2 实现 `fs/` 模块：目录树递归扫描（跳过 `.git`、`node_modules` 与隐藏目录，仅保留 `.md`/`.markdown` 与非空目录）、文件增删改重命名及合法性校验、原子写入（同目录临时文件 + 替换）及只读权限检测，并通过 `cargo test` 验证边界与异常用例
- [x] 3.3 实现 `protocol/` 模块与图片落盘命令：注册 `nibdown-file` 自定义协议，执行 `canonicalize()` 与授权根目录包含校验及图片 MIME 白名单过滤，拦截 `..` 路径遍历与越权读取，并实现图片落盘到 `<docDir>/assets/` 的命令；通过 `cargo test` 验证逃逸拦截、碰撞重命名与 MIME 校验测试

## 4. 前端服务层与状态管理实现

- [x] 4.1 实现 `src/services/storage/` 统一 `StorageAdapter`（封装桌面端工作区/单文件与移动端沙盒目录 + 导入/导出调用）及 `src/types/` 领域类型，通过 Vitest 验证适配器参数与错误处理单元测试
- [x] 4.2 实现 `src/services/markdown/` 图片路径双向映射器（文档相对路径 `./assets/...` / `assets/...` 与 `nibdown-file:` URI 互转，保留远程 `https://` 与代码块内容不被误改），通过 Vitest 覆盖中文/空格文件名与复杂 Markdown 文本测试
- [x] 4.3 实现 `src/stores/`（`workspaceStore`、`documentStore`、`preferencesStore`）与 `src/i18n/`（`zh-CN` / `en-US` 双语字典），覆盖脏状态追踪、最近打开记录与 `light`/`dark`/`system` 主题及语言持久化，通过 Vitest 验证状态流转与无改动切模式不误标脏逻辑

## 5. 自适应外壳与编辑器界面实现

- [x] 5.1 实现自适应应用外壳（`EditorWorkspacePage`、`TopBar`、桌面端可折叠 `SidebarTree` 与移动端 `MobileDrawer`），处理系统安全区（`safe-area-inset-*`）及移动端 `visualViewport` 软键盘避让，确认桌面与窄屏视口下布局无遮挡
- [x] 5.2 实现核心编辑区域：集成 `MilkdownEditor` 与 `zt-react-milkdown/style.css`，接入 `imageUpload`（`allowedProtocols: ['nibdown-file:']`、大小与格式校验、未保存文件提示）、`readOnly` 保护、`shortcutMode`、轻量源码模式切换（`SourceEditor`）及 `Ctrl/Cmd+S` 立即落盘防抖刷新，验证富文本与源码模式往返无损
- [x] 5.3 实现未保存离开拦截弹窗（切文件/切工作区/关窗拦截）、文件树新建/重命名/删除交互及运行时主题（含 OS 主题监听）和 `zh-CN`/`en-US` 语言同步，确保切换主题与语言时不丢失文档内容与撤销历史

## 6. 多端联调与验证收尾

- [x] 6.1 运行全量静态检查与单元测试（`pnpm typecheck`、`pnpm test`、`cargo test`），确认所有前后端检查 100% 通过
- [ ] 6.2 在 Windows 桌面端完成端到端冒烟验证（打开工作区/单文件、WYSIWYG 编辑、文档内查找替换、粘贴/拖入图片落盘预览、切换源码保存、主题/语言切换与未保存关窗确认）
- [ ] 6.3 在 Android 模拟器或真机完成构建与移动端冒烟验证（默认文档目录读写、系统选择器导入导出 `.md`、软键盘弹出避让与自定义协议图片渲染）
- [x] 6.4 配置开源 CI 构建工作流（`.github/workflows/ci.yml`），覆盖 Windows、macOS、Android 与 iOS（或无签名验证构建）校验流程，并更新 `README.md` 构建与开发说明
