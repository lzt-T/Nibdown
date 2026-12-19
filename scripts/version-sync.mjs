import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

// 需要保持版本号严格一致的清单文件（相对于项目根目录）
const MANIFEST_PATHS = {
  packageJson: 'package.json',
  tauriConfig: 'src-tauri/tauri.conf.json',
  cargoToml: 'src-tauri/Cargo.toml',
};

// 语义化版本正则（支持可选前导 v、预发布后缀与构建元数据）
const SEMVER_PATTERN = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

/**
 * 规范化并校验语义化版本号（去除可选前导 v）。
 */
export function normalizeVersion(input) {
  if (typeof input !== 'string') {
    throw new Error('版本号必须为字符串');
  }
  const trimmed = input.trim();
  if (!SEMVER_PATTERN.test(trimmed)) {
    throw new Error(`非法语义化版本号: "${input}"（示例: 0.1.0 或 v0.2.0-beta.1）`);
  }
  return trimmed.startsWith('v') ? trimmed.slice(1) : trimmed;
}

/**
 * 定位 Cargo.toml 中 [package] 节的行范围（不包含下一个 [section] 标题行）。
 */
function findPackageSectionBounds(lines) {
  const start = lines.findIndex((line) => /^\s*\[package\]\s*(?:#.*)?$/.test(line));
  if (start === -1) {
    throw new Error('Cargo.toml 中未找到 [package] 节');
  }
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^\s*\[/.test(lines[i])) {
      end = i;
      break;
    }
  }
  return { start, end };
}

/**
 * 从 Cargo.toml 文本的 [package] 节读取顶层 version 字段。
 */
export function readCargoPackageVersion(content) {
  const lines = content.split(/\r?\n/);
  const { start, end } = findPackageSectionBounds(lines);
  for (let i = start + 1; i < end; i += 1) {
    const match = lines[i].match(/^\s*version\s*=\s*"([^"]+)"\s*(?:#.*)?$/);
    if (match) {
      return match[1];
    }
  }
  throw new Error('Cargo.toml 的 [package] 节中未找到 version 字段');
}

/**
 * 仅更新 Cargo.toml 文本 [package] 节内的 version 字段，保留行尾风格且不改动其他节。
 */
export function updateCargoPackageVersion(content, nextVersion) {
  const version = normalizeVersion(nextVersion);
  const eol = content.includes('\r\n') ? '\r\n' : '\n';
  const lines = content.split(/\r?\n/);
  const { start, end } = findPackageSectionBounds(lines);

  for (let i = start + 1; i < end; i += 1) {
    if (/^\s*version\s*=\s*"[^"]+"(\s*(?:#.*)?)$/.test(lines[i])) {
      lines[i] = lines[i].replace(/^(\s*version\s*=\s*)"[^"]+"/, `$1"${version}"`);
      return lines.join(eol);
    }
  }
  throw new Error('Cargo.toml 的 [package] 节中未找到 version 字段');
}

/**
 * 读取 JSON 文件并在保持原始行尾与末尾换行习惯的前提下更新 version 字段。
 */
function updateJsonVersion(filePath, version) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const hasTrailingNewline = raw.endsWith('\n');
  const data = JSON.parse(raw);
  data.version = version;
  let next = JSON.stringify(data, null, 2).replace(/\n/g, eol);
  if (hasTrailingNewline) {
    next += eol;
  }
  fs.writeFileSync(filePath, next, 'utf8');
}

/**
 * 读取三处清单文件当前声明的版本号。
 */
export function readVersions(rootDir) {
  const pkgPath = path.join(rootDir, MANIFEST_PATHS.packageJson);
  const tauriPath = path.join(rootDir, MANIFEST_PATHS.tauriConfig);
  const cargoPath = path.join(rootDir, MANIFEST_PATHS.cargoToml);

  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const tauri = JSON.parse(fs.readFileSync(tauriPath, 'utf8'));
  const cargo = readCargoPackageVersion(fs.readFileSync(cargoPath, 'utf8'));

  return {
    [MANIFEST_PATHS.packageJson]: pkg.version,
    [MANIFEST_PATHS.tauriConfig]: tauri.version,
    [MANIFEST_PATHS.cargoToml]: cargo,
  };
}

/**
 * 校验三处清单版本号是否与目标 tag/version 完全一致。
 */
export function checkVersions(tagOrVersion, rootDir) {
  const expected = normalizeVersion(tagOrVersion);
  const versions = readVersions(rootDir);
  const mismatches = Object.entries(versions)
    .filter(([, actual]) => actual !== expected)
    .map(([file, actual]) => ({ file, actual, expected }));

  return {
    ok: mismatches.length === 0,
    expected,
    versions,
    mismatches,
  };
}

/**
 * 统一更新三处清单文件中的版本号。
 */
export function syncVersions(nextVersion, rootDir) {
  const version = normalizeVersion(nextVersion);
  const pkgPath = path.join(rootDir, MANIFEST_PATHS.packageJson);
  const tauriPath = path.join(rootDir, MANIFEST_PATHS.tauriConfig);
  const cargoPath = path.join(rootDir, MANIFEST_PATHS.cargoToml);

  updateJsonVersion(pkgPath, version);
  updateJsonVersion(tauriPath, version);

  const cargoRaw = fs.readFileSync(cargoPath, 'utf8');
  fs.writeFileSync(cargoPath, updateCargoPackageVersion(cargoRaw, version), 'utf8');

  return version;
}

/**
 * 解析命令行参数（支持 --check <tag>、--set <version> 与可选 --root <dir>）。
 */
function parseArgs(argv) {
  let mode = null;
  let value = null;
  let rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--check' || arg === '--set') {
      mode = arg;
      value = argv[i + 1] ?? null;
      i += 1;
    } else if (arg === '--root') {
      const nextRoot = argv[i + 1];
      if (!nextRoot) {
        throw new Error('--root 缺少目录参数');
      }
      rootDir = path.resolve(nextRoot);
      i += 1;
    } else {
      throw new Error(`未知参数: ${arg}`);
    }
  }

  if (!mode || !value) {
    throw new Error('用法: node scripts/version-sync.mjs --check <tag> | --set <version> [--root <dir>]');
  }
  return { mode, value, rootDir };
}

/**
 * 判断当前模块是否作为 CLI 入口直接执行（兼容 Windows 盘符大小写差异）。
 */
function isDirectExecution() {
  if (!process.argv[1]) {
    return false;
  }
  const current = path.resolve(fileURLToPath(import.meta.url));
  const invoked = path.resolve(process.argv[1]);
  return process.platform === 'win32'
    ? current.toLowerCase() === invoked.toLowerCase()
    : current === invoked;
}

/**
 * CLI 主入口。
 */
function main() {
  const { mode, value, rootDir } = parseArgs(process.argv.slice(2));
  if (mode === '--check') {
    const result = checkVersions(value, rootDir);
    if (!result.ok) {
      console.error(`版本号不一致（期望: ${result.expected}）:`);
      for (const item of result.mismatches) {
        console.error(`  - ${item.file}: 实际 "${item.actual}", 期望 "${item.expected}"`);
      }
      process.exitCode = 1;
      return;
    }
    console.log(`版本号校验通过: ${result.expected}`);
    return;
  }

  const updated = syncVersions(value, rootDir);
  console.log(`已同步版本号至 ${updated}: ${Object.values(MANIFEST_PATHS).join(', ')}`);
}

if (isDirectExecution()) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
