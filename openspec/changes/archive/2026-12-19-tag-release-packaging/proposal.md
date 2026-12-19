# Proposal

## Why

当前 Nibdown 仅在 `.github/workflows/ci.yml` 中配置了面向分支推送与 Pull Request 的基础检查与调试构建，尚无推送 Git tag 时自动打包多平台安装包并创建 GitHub Release 的发布流程。同时，尽管后端（`src-tauri/src/commands/workspace.rs`）与 `src-tauri/tauri.conf.json` 已支持 Linux 桌面平台，但 CI 的 `desktop-build` 矩阵、`app-foundation` 规格以及 `README.md` 均遗漏了 Linux，导致桌面端覆盖与文档不一致。引入基于 tag 触发的自动打包发布工作流并补齐 Linux 支持，可以让每次版本发布做到可重复、可校验且零遗漏。

## What Changes

- **新增 tag 触发的多平台自动打包发布工作流（`.github/workflows/release.yml`）**：监听 `v*.*.*`（含预发布版本如 `v0.2.0-beta.1`）tag 推送，并支持 `workflow_dispatch` 按指定 tag 手动重跑。
- **强化版本号一致性校验并引入同步脚本（`scripts/version-sync.mjs`）**：发版前强校验 Git tag（去除前导 `v`）与 `package.json`、`src-tauri/tauri.conf.json`、`src-tauri/Cargo.toml` 三处版本号完全一致，不一致时快速失败；提供零依赖 Node ESM 脚本支持 `--check` 校验与本地统一更新版本号。
- **并行打包四大目标平台产物并挂载至 Draft GitHub Release**（自动生成更新日志，含 `-` 的 tag 标记为 prerelease，由维护者核对产物齐全后手动点击发布）：
  - **Windows**（`windows-latest`，`x86_64-pc-windows-msvc`）：免签 NSIS `.exe` 与 WiX `.msi`。
  - **macOS**（`macos-latest`，`aarch64-apple-darwin` 与 `x86_64-apple-darwin` 独立任务）：免签 `.dmg`，按架构区分文件名以避免冲突。
  - **Linux**（固定 `ubuntu-22.04`，`x86_64-unknown-linux-gnu`）：免签 `.AppImage`、`.deb` 与 `.rpm`（保障更广泛的 glibc 兼容性）。
  - **Android**（`ubuntu-latest`）：通过 4 个 GitHub Secrets（`ANDROID_KEYSTORE_BASE64`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD`）注入正式 Keystore 签名的 Universal 单包 Release `.apk`，上传前执行 `apksigner verify` 验签；任意 Secret 缺失时在准备阶段快速失败。
- **Android Gradle 环境变量签名接入**：修改 `src-tauri/gen/android/app/build.gradle.kts`，在环境变量齐全时启用 `signingConfigs.release`，未配置环境变量时不影响本地未签名或 debug 构建。
- **补齐项目遗漏的 Linux 桌面端支持**：在 `.github/workflows/ci.yml` 的 `desktop-build` 矩阵中补充 `ubuntu-22.04`，同步更新 `app-foundation` 规格与 `README.md`（覆盖 Windows、macOS、Linux、iOS、Android 五端），并在 `README.md` 中补充首次生成 Android Keystore、配置 Secrets 与 tag 发版步骤。
- **明确不纳入本次变更（Out of Scope）**：iOS `.ipa` CI 打包与 Apple 证书/描述文件配置、Windows/macOS 代码签名与公证、应用内自动更新（`tauri-plugin-updater`）、Android `.aab` 与 Google Play 上架流程。

## Capabilities

### New Capabilities
- `release-automation`: 定义基于 Git tag 触发的多平台自动打包、版本号一致性校验、Android 正式签名与验签、以及 Draft GitHub Release 幂等发布行为。

### Modified Capabilities
- `app-foundation`: 将跨平台应用打包与初始化范围从四端扩展至五端（补齐 Linux 桌面端），并补充 Linux 桌面构建校验场景。

## Impact

- **CI/CD 工作流**：新增 `.github/workflows/release.yml`；修改 `.github/workflows/ci.yml`（`desktop-build` 矩阵增加 `ubuntu-22.04` 及对应 Linux 依赖安装）。
- **版本脚本与测试**：新增 `scripts/version-sync.mjs` 与对应单元测试文件（如 `scripts/version-sync.test.ts` 或 `src/test/` 下遵循现有 Vitest 发现规则的测试）。
- **Android 构建配置**：修改 `src-tauri/gen/android/app/build.gradle.kts`，增加由环境变量驱动的 `signingConfigs.release`。
- **文档与规格**：更新 `README.md`（Linux 平台与环境依赖、Android Keystore Secrets 配置与发版流程），新增 `release-automation` 规格并更新 `app-foundation` 规格。
- **运行时代码与依赖**：不改动前端业务代码、Rust 核心源码、Tauri Capabilities 与 `package.json` 依赖。
