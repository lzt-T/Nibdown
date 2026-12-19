# Design

## Context

当前 Nibdown 已具备可运行的基础 CI（`.github/workflows/ci.yml`），在 `push` 和 `pull_request` 时执行前端/Rust 检查、Windows/macOS 调试构建、Android Debug APK 构建和 iOS Rust 编译检查。仓库目前尚无历史 git tag 与发布工作流；`src-tauri/tauri.conf.json` 已设置 `bundle.targets: "all"` 与全套桌面/移动图标，`src-tauri/src/commands/workspace.rs` 已识别 `linux` 平台，但 `ci.yml` 的 `desktop-build` 矩阵缺少 Linux；`src-tauri/gen/android/app/build.gradle.kts` 中的 `release` 构建类型尚未配置 `signingConfigs`。

变更动机见 [proposal.md](./proposal.md)，具体行为契约见 [specs/release-automation/spec.md](./specs/release-automation/spec.md) 与 [specs/app-foundation/spec.md](./specs/app-foundation/spec.md)。

## Goals / Non-Goals

**Goals:**
- 通过单一工作流 `.github/workflows/release.yml` 在推送 `v*.*.*` tag 或手动 `workflow_dispatch` 时，完成校验、创建/复用 Draft Release 以及四大目标平台的并行打包与产物挂载。
- 发版前快速失败：版本号不一致或 Android 签名 Secrets 缺失时在 `prepare` 阶段即终止，不浪费多平台 runner 构建时间。
- 保障跨平台安装包命名唯一、可幂等重跑，且 Android Release APK 经过正式签名与 `apksigner verify` 校验。
- 补齐 `.github/workflows/ci.yml` 中遗漏的 Linux 桌面端构建校验。

**Non-Goals:**
- 不引入任何新的 npm 或 Rust 依赖（版本同步脚本使用纯 Node.js ESM，工作流复用官方 GitHub Actions 与 `gh` CLI）。
- 不配置 Windows/macOS 代码签名证书、Apple 公证或 iOS `.ipa` 打包。
- 不改变前端业务代码、Rust 核心代码及 Tauri Capabilities 权限边界。
- 不配置 `tauri-plugin-updater` 更新清单或 Google Play `.aab` 发布流程。

## Decisions

### 1. 工作流拓扑：`prepare` 单点门禁 + 并行构建任务

```text
  git push origin vX.Y.Z  /  workflow_dispatch(tag)
                         |
                         v
  +-----------------------------------------------+
  | prepare (ubuntu-latest)                       |
  |  1. Resolve target tag & prerelease flag      |
  |  2. Checkout exact tag ref                    |
  |  3. node scripts/version-sync.mjs --check tag |
  |  4. Check 4 Android signing secrets exist     |
  |  5. Create or reuse Draft GitHub Release      |
  |  -> outputs: tag, version, release_id         |
  +-----------------------------------------------+
            |                        |
            v                        v
  +------------------------+  +------------------------+
  | build-desktop (matrix) |  | build-android          |
  |  * windows-latest x64  |  |  ubuntu-latest         |
  |  * macos-latest arm64  |  |  JDK 17 + NDK 27       |
  |  * macos-latest x64    |  |  decode keystore       |
  |  * ubuntu-22.04 x64    |  |  tauri android build   |
  |  tauri-action -> draft |  |  apksigner verify      |
  +------------------------+  |  gh release upload     |
                              |  cleanup keystore      |
                              +------------------------+
```

- **权限最小化**：顶层仅声明 `permissions: contents: write`（用于创建 Draft Release 与上传资产）。
- **并发与重跑**：使用 `concurrency` 按 tag 分组（避免同一 tag 并发创建重复 Release）。
- **原因与备选**：相比让每个矩阵任务各自检查版本和调用 `tauri-action` 创建 Release（容易产生竞态或重复 Draft Release），先由 `prepare` 统一门禁并输出 `release_id`，再把 `release_id` 传给下游任务，可以消除竞态并做到秒级快速失败。

### 2. 版本号校验与同步脚本：`scripts/version-sync.mjs`

- 零依赖纯 Node.js ESM 脚本，支持两种模式：
  - `node scripts/version-sync.mjs --check <tag>`：校验 `package.json`、`src-tauri/tauri.conf.json`、`src-tauri/Cargo.toml` 中 `[package]` 节的 `version` 是否全部等于 `<tag>` 去掉前导 `v` 后的语义化版本号；任一不一致时打印逐文件对比并以非零状态退出。
  - `node scripts/version-sync.mjs --set <version>`：校验 `<version>` 为合法语义化版本（支持 `-prerelease` 后缀），原子更新上述三处版本号。
- **TOML 安全边界**：修改或读取 `src-tauri/Cargo.toml` 时，按节定位 `[package]` 块至下一个 `[section]` 标题之间，只匹配该块顶层的 `version = "..."`，绝不使用全局正则替换以免误伤 `[dependencies]` 或其他节的 `version` 字段。
- **测试放置策略**：仓库 `vitest.config.ts` 的 `include` 为 `['src/**/*.test.ts', 'src/**/*.test.tsx']`。因此将 `version-sync.mjs` 的单元测试放在 `src/test/version-sync.test.ts`（通过 `node:child_process` 或直接导入 `scripts/version-sync.mjs` 导出的纯函数测试，使用临时目录夹具避免改动真实项目文件），无需改动 `vitest.config.ts` 或引入新测试框架。

### 3. Draft GitHub Release 幂等创建与复用

- 在 `prepare` 阶段使用 `gh` CLI：
  1. 先执行 `gh release view "$TAG" --json databaseId,isDraft`，若已存在：
     - 若为 Draft，直接复用其 `databaseId`；
     - 若已正式发布（`isDraft == false`），直接报错终止，防止静默覆写已公开版本。
  2. 若不存在，则执行 `gh release create "$TAG" --draft --generate-notes --title "$TAG"`（若 tag 包含 `-`，追加 `--prerelease`），并读取返回的 `databaseId` 作为 `release_id` 输出。
- **原因与备选**：相比直接正式发布，Draft 模式在某个平台构建偶发失败时不会向用户暴露残缺安装包，维护者确认四端产物齐全后再手动点击 Publish。

### 4. 桌面端打包：复用 `tauri-apps/tauri-action@v0` + 固定 `ubuntu-22.04`

- 矩阵包含 4 个独立目标：
  1. `windows-latest` / `x86_64-pc-windows-msvc`：产出 NSIS `.exe` 与 WiX `.msi`。
  2. `macos-latest` / `aarch64-apple-darwin`：产出 Apple Silicon `.dmg`。
  3. `macos-latest` / `x86_64-apple-darwin`：产出 Intel `.dmg`（显式通过 `dtolnay/rust-toolchain` 安装 `x86_64-apple-darwin` target）。
  4. `ubuntu-22.04` / `x86_64-unknown-linux-gnu`：安装 `libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf`，产出 `.AppImage`、`.deb` 与 `.rpm`。
- **glibc 兼容性**：Linux 打包固定使用 `ubuntu-22.04` 而非 `ubuntu-latest`（Ubuntu 24.04），避免生成的 `.AppImage` 与二进制依赖过高 glibc 版本而无法在较旧发行版运行。
- **挂载共享 Draft Release**：向 `tauri-apps/tauri-action@v0` 传入 `releaseId: ${{ needs.prepare.outputs.release_id }}` 与 `args: --target <target>`，并设置 `uploadPlainBinary: false`、`releaseAssetNamePattern`（或依赖 Tauri 按架构命名并验证 macOS `aarch64` / `x86_64` `.dmg` 不重名，例如 Tauri 默认产出 `Nibdown_<version>_aarch64.dmg` 与 `Nibdown_<version>_x64.dmg`，上传时以 `--clobber` 或 `tauri-action` 资产覆盖语义避免冲突）。
- **备选方案**：macOS Universal 单包体积接近双架构之和且构建更慢，拆分为 `aarch64` 与 `x86_64` 两个独立 `.dmg` 可显著减小用户下载体积。

### 5. Android 正式签名、Universal APK 与验签

- **Gradle 环境变量驱动签名**：在 `src-tauri/gen/android/app/build.gradle.kts` 中读取 4 个环境变量：`ANDROID_KEYSTORE_PATH`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD`。仅当四个值均非空时创建 `signingConfigs.create("release")` 并绑定到 `buildTypes.release.signingConfig`。本地开发未设置这些变量时跳过配置，确保 `debug` 构建与无密钥 Gradle 同步完全不受影响。
- **CI 执行步骤**：
  1. 复用与 `ci.yml` 一致的 Java 17、Android SDK、NDK `27.1.12297006` 与 4 个 Rust Android targets（`aarch64-linux-android`、`armv7-linux-androideabi`、`i686-linux-android`、`x86_64-linux-android`）。
  2. 将 `ANDROID_KEYSTORE_BASE64` 解码写入 `${{ runner.temp }}/nibdown-release.keystore`（不在仓库目录内落盘）。
  3. 执行 `pnpm tauri android build --apk`（不传 `--debug`、不传 `--split-per-abi`），产出 Universal Release `.apk`。
  4. 定位生成的 APK（`src-tauri/gen/android/app/build/outputs/apk/universal/release/*.apk`），使用 Android SDK build-tools 中的 `apksigner verify --verbose` 校验签名有效性。
  5. 复制/重命名为 `Nibdown_${VERSION}_android_universal.apk`，通过 `gh release upload "$TAG" ... --clobber` 上传至 Draft Release。
  6. 增加 `if: always()` 步骤强制删除 `${{ runner.temp }}/nibdown-release.keystore`。
- **关于 `versionCode`**：Tauri 2 会依据语义化版本 `major.minor.patch` 自动计算并写入 `tauri.properties` 的 `tauri.android.versionCode`，正常递增发版支持用户直接覆盖安装；对于带 `-beta.1` 等后缀的预发布版本，需留意其 `versionCode` 可能与同 `major.minor.patch` 的正式版相同，应在文档中提示预发布 APK 仅作测试用途。

### 6. CI 补齐 Linux 桌面端构建

- 在 `.github/workflows/ci.yml` 的 `desktop-build` 矩阵中新增 `ubuntu-22.04`，并在仅限 Linux runner（`if: runner.os == 'Linux'`）的步骤中安装 `libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf`，与 Windows/macOS 统一执行 `pnpm tauri build --debug --no-bundle`。
- `README.md` 同步更新为支持 Windows、macOS、Linux、iOS、Android，并补充 Linux 系统依赖、首次生成 `.keystore` 命令、4 个 GitHub Secrets 说明及标准发版步骤。

## Risks / Trade-offs

- **[Risk] Windows / macOS 免签包首次运行时触发 SmartScreen 或 Gatekeeper 拦截** → 在 `README.md` 及发版说明中提供简要提示（macOS 可右键打开或执行 `xattr -cr`）；待后续具备证书后再单独扩展签名流程。
- **[Risk] Android `.keystore` 丢失会导致后续版本无法覆盖安装** → 在 `README.md` 中明确提示将 `.keystore` 文件及密码做离线安全备份，绝不提交至 Git 仓库。
- **[Risk] `tauri-apps/tauri-action` 在重跑时对已存在同名资产的处理差异** → 实施时确认 `tauri-action@v0` 对 `releaseId` 下同名资产的覆盖行为；若其默认不覆写，则改用 `gh release upload --clobber` 统一上传各平台安装包，确保重跑幂等。
- **[Risk] `ubuntu-22.04` 镜像未来退役或 Tauri/Rust 依赖版本漂移** → 当前 22.04 LTS 仍为 GitHub Actions 官方长期支持镜像，后续升级周期内按需调整。
- **[Risk] 预发布标签（如 `v0.2.0-beta.1`）与正式版 `v0.2.0` 的 Android `versionCode` 冲突** → Tauri 2 基于 `major.minor.patch` 推导 `versionCode`，在 `README.md` 中说明预发布 APK 与同版本号正式版可能无法直接覆盖，建议测试后卸载再装或仅在 `patch` 递增后发布正式版。
