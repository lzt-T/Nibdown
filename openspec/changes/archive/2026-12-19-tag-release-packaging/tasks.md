# Tasks

## 1. 版本号一致性校验与同步脚本

- [x] 1.1 新增零依赖脚本 `scripts/version-sync.mjs`，实现 `--check <tag>`（校验 `package.json`、`src-tauri/tauri.conf.json`、`src-tauri/Cargo.toml` `[package]` 节的 `version` 与去 `v` 后的 tag 一致，不一致打印逐文件差异并返回非零退出码）与 `--set <version>`（仅更新上述三处版本号而不改动 `Cargo.toml` 依赖约束），并运行 `node scripts/version-sync.mjs --check v0.1.0` 验证当前仓库返回 0。
- [x] 1.2 在 `src/test/version-sync.test.ts` 新增 Vitest 单元测试（使用临时目录夹具），覆盖 `--check` 一致/不一致/预发布 tag 与 `--set` 更新不误伤 `Cargo.toml` `[dependencies]` 版本的场景，并验证 `pnpm exec vitest run src/test/version-sync.test.ts` 全部通过。

## 2. Android Release 环境变量签名配置

- [x] 2.1 修改 `src-tauri/gen/android/app/build.gradle.kts`，当 `ANDROID_KEYSTORE_PATH`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD` 四个环境变量均非空时创建 `signingConfigs.create("release")` 并绑定到 `buildTypes.release.signingConfig`，未设置环境变量时保持安全跳过；确认 Gradle 脚本语法无误且不影响本地无密钥 debug 构建路径。

## 3. Tag 触发的多平台发布工作流

- [x] 3.1 新增 `.github/workflows/release.yml`，配置 `push.tags: ['v*.*.*']` 与 `workflow_dispatch`（带 `tag` 输入参数）、顶层 `permissions: contents: write` 及按 tag 分组的 `concurrency`。
- [x] 3.2 在 `.github/workflows/release.yml` 中实现 `prepare` 任务：解析目标 tag 与 prerelease 标记、检出对应 tag 引用、执行 `node scripts/version-sync.mjs --check`、校验 4 个 Android 签名 Secrets 非空（缺失时列出名称并快速失败）、创建或复用 Draft GitHub Release（已正式发布则报错终止），并输出 `tag`、`version` 与 `release_id`。
- [x] 3.3 在 `.github/workflows/release.yml` 中实现 `build-desktop` 4 目标矩阵（`windows-latest`/`x86_64-pc-windows-msvc`、`macos-latest`/`aarch64-apple-darwin`、`macos-latest`/`x86_64-apple-darwin`、`ubuntu-22.04`/`x86_64-unknown-linux-gnu`），安装平台依赖与对应 Rust target，通过 `tauri-apps/tauri-action@v0`（绑定 `releaseId`）构建并上传架构唯一的安装包，确保重跑时可覆写同名资产而不冲突。
- [x] 3.4 在 `.github/workflows/release.yml` 中实现 `build-android` 任务：配置 Java 17、Android SDK、NDK `27.1.12297006` 与 4 个 Rust Android targets，将 `ANDROID_KEYSTORE_BASE64` 解码至 `${{ runner.temp }}/nibdown-release.keystore`，执行 `pnpm tauri android build --apk`，使用 `apksigner verify --verbose` 验签，重命名为 `Nibdown_<version>_android_universal.apk` 并通过 `gh release upload --clobber` 上传，最后通过 `if: always()` 步骤强制删除临时 keystore。

## 4. 补齐 Linux 桌面端 CI 与发布文档

- [x] 4.1 修改 `.github/workflows/ci.yml` 的 `desktop-build` 矩阵，增加 `ubuntu-22.04` 并在 `if: runner.os == 'Linux'` 条件下安装 `libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf`，验证矩阵覆盖 Windows、macOS 与 Linux 三端。
- [x] 4.2 更新 `README.md`，将跨平台说明从四端补齐为五端（Windows、macOS、Linux、iOS、Android），补充 Linux 系统依赖与打包命令、首次生成 Android `.keystore` 与配置 4 个 GitHub Secrets 的步骤、keystore 离线备份提示、免签桌面包首次运行提示、预发布版本 Android `versionCode` 注意事项及标准 tag 发版流程。

## 5. 集成校验

- [x] 5.1 对 `.github/workflows/release.yml` 与 `.github/workflows/ci.yml` 执行 YAML 语法解析校验，确认无缩进或语法错误。
- [x] 5.2 运行 `node scripts/version-sync.mjs --check v0.1.0` 及 `pnpm exec vitest run src/test/version-sync.test.ts`，确认版本脚本与测试均通过；验证 `git diff` 仅包含本次变更声明的文件且未改动 `package.json` 依赖与业务代码。

## Workflow follow-up

- 在 GitHub 仓库 Settings -> Secrets and variables -> Actions 中配置 `ANDROID_KEYSTORE_BASE64`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD` 后，推送一个测试/预发布 tag（如 `v0.1.1-rc.1`）实测完整四端打包与 Draft Release 产物挂载。
- 完成代码评审与验证后归档变更并核对归档后的规格。
