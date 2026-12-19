# Design

## Context

Nibdown 基于 Tauri 2.0 + React 18 + TypeScript + Rust 构建。当前代码库已具备 Linux 基础运行条件：
- `src-tauri/src/commands/workspace.rs` 的 `get_app_environment` 已识别并返回 `"linux"`；
- `src/types/workspace.ts` 的 `platform` 联合类型已包含 `'linux'`；
- `src/components/TopBar/index.tsx` 已在非 Apple 桌面端显示 `Ctrl+` 修饰符；
- `src-tauri/capabilities/default.json` 使用 `desktop-schema.json` 的最小权限集合；
- `.github/workflows/ci.yml` 的 `frontend-and-rust-checks` 已在 `ubuntu-latest` 上安装 `libwebkit2gtk-4.1-dev`、`libappindicator3-dev`、`librsvg2-dev`、`patchelf` 并运行 `cargo test`。

动机与变更范围见 `proposal.md`；可观察行为契约见 `specs/app-foundation/spec.md` 与 `specs/local-image-assets/spec.md`。

## Goals / Non-Goals

**Goals:**
- 以最小改动将 Linux 桌面端纳入与 Windows / macOS 同级的打包、CI 验证与文档支持。
- 消除 3 处已排查出的 Linux 运行时/兼容性隐患（`win.setTheme` 未捕获拒绝、POSIX `%2F` 双前导斜杠、Linux 系统与 CJK 字体回退）。
- 保证 CI 中的 Linux 打包验证稳定快速，不引入易受外网波动影响的构建步骤。

**Non-Goals:**
- 不引入 `.md` / `.markdown` 系统文件关联、单实例或 CLI 文件路径参数启动流程。
- 不新建独立的 GitHub Release 多端自动发版流水线，也不维护 Flatpak / Snap / AUR 配方。
- 不改变既有 `AppState` 授权根目录模型、CSP 或 Capabilities 权限边界。
- 不在二进制中强制禁用 WebKitGTK DMA-BUF 硬件加速，仅在 README 提供环境变量排查指引。

## Decisions

### 1. Tauri Linux 打包元数据与图标配置（`src-tauri/tauri.conf.json`）

- **选择**：
  - 保留 `"targets": "all"`（默认覆盖 Linux 的 `deb`、`rpm`、`appimage`）。
  - 补齐 `bundle.category: "Productivity"`（Tauri v2 Schema 合法枚举值，打包器会映射到 freedesktop `Office` 分类；`"Office"` 本身并非 Tauri v2 Schema 合法值）。
  - 补齐 `bundle.shortDescription` 与 `bundle.longDescription`（复用产品简介文案，保证 `.desktop` 的 `Comment` 与 `.deb` / `.rpm` 控制文件完整）。
  - 新增 `bundle.linux` 区块：
    - `deb`: `{ "section": "editors", "priority": "optional" }`，不硬编码 `depends` 列表（交由 Tauri bundler 自动探测当前发行版运行时依赖，避免不同 Ubuntu/Debian 版本包名差异导致安装失败）。
    - `appimage`: `{ "bundleMediaFramework": false }`，Markdown 编辑器无需捆绑音视频框架，避免产物体积膨胀。
  - 在 `bundle.icon` 中补充仓库已有的 `"icons/64x64.png"` 与 `"icons/icon.png"`，完善 Linux hicolor 图标主题的多尺寸覆盖。
- **备选方案与权衡**：
  - *硬编码 `bundle.linux.deb.depends`*：在跨 Ubuntu 22.04 / 24.04 或 Debian 12 时 `libwebkit2gtk-4.1-0` 等依赖名或 ABI 存在差异，维护成本高于自动探测，故不采用。
  - *把 `targets` 收窄为 `["deb"]`*：会限制本地或后续发版构建 `appimage`/`rpm`，保持 `"all"` 并仅在 CI 参数里限定 `--bundles deb` 更灵活。

### 2. CI 验证策略（`.github/workflows/ci.yml`）

- **选择**：在 `desktop-build` 矩阵新增 `ubuntu-latest`：
  - 条件安装 Linux Tauri 依赖（`if: runner.os == 'Linux'`，复用 `frontend-and-rust-checks` 已有的 `libwebkit2gtk-4.1-dev`、`libappindicator3-dev`、`librsvg2-dev`、`patchelf`）。
  - 在 Linux runner 上执行 `pnpm tauri build --debug --bundles deb`；Windows 与 macOS 继续执行 `pnpm tauri build --debug --no-bundle`。
- **备选方案与权衡**：
  - *Option 1（全平台统一 `--no-bundle`）*：最快，但完全不执行 Linux bundler，无法发现 `tauri.conf.json` 元数据、图标尺寸或 `.desktop` 模板问题。
  - *Option 3（在 CI 打全 `deb` + `rpm` + `appimage`）*：需额外安装 `rpm` 工具，且 AppImage 打包过程会从外网拉取 `linuxdeploy`，容易因网络抖动导致 CI 不稳定。
  - *Option 2（当前选择）*：`dpkg-deb` 为 `ubuntu-latest` 原生内置，零额外网络依赖，耗时增量可控（约十余秒），同时验证了完整编译与真实 Linux 安装包结构。

### 3. Linux 运行时三处最小加固

1. **窗口主题同步异步拒绝兜底（`src/hooks/useThemeSync.ts`）**
   - `win.setTheme(...)` 返回 `Promise<void>`，现有同步 `try/catch` 无法捕获异步 rejection。在 Linux/GTK 下部分窗口管理器或会话不支持动态切换原生标题栏主题时，改为 `void win.setTheme(...).catch(() => {})` 可避免控制台未捕获 Promise 错误，同时不影响外壳与编辑器主题立即生效。
2. **自定义协议 POSIX 双前导斜杠规范化（`src-tauri/src/protocol/mod.rs`）**
   - Tauri 2 的 `convertFileSrc` 在 POSIX 平台（Linux / macOS）上对绝对路径做 `encodeURIComponent` 后生成形如 `nibdown-file://localhost/%2Fhome%2Fuser%2F...` 的 URI；服务端 `request.uri().path()` 经 `percent_decode_str` 解码后会得到 `//home/user/...`。
   - POSIX 规范将精确两个前导斜杠 `//` 保留为实现定义语义。因此在 `normalize_uri_fs_path` 中保留现有 Windows `/D:/... -> D:/...` 分支，并对其他以 `//` 开头的路径执行 `format!("/{}", uri_path.trim_start_matches('/'))`（将连续前导斜杠折叠为单个 `/`）。
   - 该折叠仅作用于前导根斜杠，不削弱后续的 `Component::ParentDir`（`..`）检查与 `AppState::ensure_path_authorized` 规范化授权校验。
   - 在 `protocol::tests` 中补充对 `/%2F...` 编码形式（POSIX 风格路径）的单元测试，并在 Windows/Linux 上均保持可运行。
3. **Linux 系统与 CJK 字体回退（`src/styles/theme.css`）**
   - 在现有 `font-family` 中保留 macOS / Windows 字体顺序，并在通用 `sans-serif` 之前补充常见 Linux 桌面与中文字体：`'Ubuntu'`, `'Cantarell'`, `'Noto Sans'`, `'Noto Sans CJK SC'`, `'Source Han Sans SC'`, `'WenQuanYi Micro Hei'`。

## Risks / Trade-offs

- **[Risk] Linux Wayland + NVIDIA 显卡下 WebKitGTK 4.1 出现白屏、闪烁或 DMA-BUF 崩溃** → Mitigation：不在应用内强行关闭硬件加速（以免拖累其他正常 Linux 环境），而在 `README.md` 明确记录 `WEBKIT_DISABLE_DMABUF_RENDERER=1` 排查方法。
- **[Risk] 精简桌面环境或容器缺少 `xdg-desktop-portal` / GTK 主题图标，导致文件对话框退化或标题栏主题不响应** → Mitigation：`useThemeSync.ts` 已对 `win.setTheme` 异步拒绝静默降级；文件对话框沿用 Tauri 官方 `tauri-plugin-dialog` 的 GTK3 / portal 原生机制。
- **[Risk] 本地开发机为 Windows，无法直接实测 Linux 运行时与 `.deb` 安装包** → Mitigation：通过 `src-tauri/src/protocol/mod.rs` 的纯字符串路径规范化与单元测试在 Windows 侧先验证协议逻辑，并通过推送分支后的 GitHub Actions `ubuntu-latest` `desktop-build` 任务实测编译与 `.deb` 打包。
