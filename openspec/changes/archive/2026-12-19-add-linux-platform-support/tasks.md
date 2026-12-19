# Tasks

## 1. Tauri Linux 打包元数据与图标配置

- [x] 1.1 更新 `src-tauri/tauri.conf.json`：保持 `bundle.targets` 为 `"all"`，补充 `bundle.category`（`"Productivity"`）、`bundle.shortDescription`、`bundle.longDescription`、`bundle.linux`（`deb: { section: "editors", priority: "optional" }`、`appimage: { bundleMediaFramework: false }`），并将已有 `icons/64x64.png` 与 `icons/icon.png` 加入 `bundle.icon`；对照 `node_modules/@tauri-apps/cli/config.schema.json` 或 JSON 校验确认所有字段合法且目标图标文件均存在

## 2. Linux 运行时代码加固与单元测试

- [x] 2.1 更新 `src-tauri/src/protocol/mod.rs` 的 `normalize_uri_fs_path`：保留 Windows `/D:/...` -> `D:/...` 分支，对解码后以 `//` 开头的非 Windows 路径折叠连续前导斜杠为单个 `/`（如 `//home/...` -> `/home/...`），并补充简体中文注释；在 `protocol::tests` 新增单元测试覆盖 `/%2Fhome%2Fuser%2F...` 等百分号编码斜杠路径与 Windows 盘符路径的规范化结果，运行 `cargo test --manifest-path src-tauri/Cargo.toml protocol` 验证通过
- [ ] 2.2 更新 `src/hooks/useThemeSync.ts`：为 `win.setTheme(...)` 调用补充 `.catch(() => {})`，确保 Linux 窗口管理器不支持原生标题栏主题切换时不会产生未捕获 Promise 拒绝；运行 `pnpm typecheck` 与 `pnpm test` 验证无回归
- [ ] 2.3 更新 `src/styles/theme.css`：在全局 `font-family` 回退链中补充 Linux 常见系统与中文字体（`'Ubuntu'`、`'Cantarell'`、`'Noto Sans'`、`'Noto Sans CJK SC'`、`'Source Han Sans SC'`、`'WenQuanYi Micro Hei'`），保留现有 macOS / Windows 字体与 hex/rgba 变量约束；运行 `pnpm build` 确认构建产物 CSS 无未展开 `@layer` 且无 `oklch(`

## 3. CI 流水线扩展

- [x] 3.1 更新 `.github/workflows/ci.yml` 的 `desktop-build` 任务：在 `matrix.os` 新增 `ubuntu-latest`，增加 `if: runner.os == 'Linux'` 的系统依赖安装步骤（`libwebkit2gtk-4.1-dev`、`libappindicator3-dev`、`librsvg2-dev`、`patchelf`），并在 Linux 上执行 `pnpm tauri build --debug --bundles deb`（Windows 与 macOS 保持 `pnpm tauri build --debug --no-bundle`）；核对 YAML 语法无误

## 4. 文档更新

- [x] 4.1 更新 `README.md`：将支持平台描述更新为 Windows、macOS、Linux、iOS 与 Android 五端，在环境要求与构建章节补充 Linux（Debian/Ubuntu、Fedora、Arch）依赖安装、桌面构建/打包命令以及 Wayland/NVIDIA 环境下 `WEBKIT_DISABLE_DMABUF_RENDERER=1` 排查提示；通读确认命令与 `ci.yml`、`tauri.conf.json` 保持一致

## 5. 集成验证与回归检查

- [ ] 5.1 在本地依次运行 `pnpm typecheck`、`pnpm test`、`pnpm build` 与 `cargo test --manifest-path src-tauri/Cargo.toml`，确认全部通过且无新增编译警告或孤儿代码
- [ ] 5.2 确认 `git diff` 仅涉及 `src-tauri/tauri.conf.json`、`src-tauri/src/protocol/mod.rs`、`src/hooks/useThemeSync.ts`、`src/styles/theme.css`、`.github/workflows/ci.yml` 与 `README.md`（不改动权限边界与 CSP），推送后在 GitHub Actions 中验证 `desktop-build (ubuntu-latest)` 成功编译并生成 `.deb` 安装包

## Workflow follow-up

- 变更完成并确认验收后，可使用 `/openspec-archive-change` 同步规格并归档 `add-linux-platform-support`。
