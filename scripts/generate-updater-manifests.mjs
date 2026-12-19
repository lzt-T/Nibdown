import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

// 桌面端更新清单需要覆盖的 Tauri 平台键及对应资产匹配规则
const DESKTOP_PLATFORM_RULES = [
  {
    key: 'windows-x86_64',
    label: 'Windows x64 NSIS (.exe)',
    match: (name) => /-setup\.exe$/i.test(name),
  },
  {
    key: 'darwin-aarch64',
    label: 'macOS aarch64 (.app.tar.gz)',
    match: (name) =>
      /\.app\.tar\.gz$/i.test(name) &&
      /(?:aarch64|arm64)/i.test(name) &&
      !/(?:x86_64|x64)/i.test(name),
  },
  {
    key: 'darwin-x86_64',
    label: 'macOS x86_64 (.app.tar.gz)',
    match: (name) =>
      /\.app\.tar\.gz$/i.test(name) && /(?:x86_64|x64)/i.test(name),
  },
  {
    key: 'linux-x86_64',
    label: 'Linux x64 (.AppImage)',
    match: (name) => /\.AppImage$/i.test(name),
  },
];

// SHA-256 十六进制摘要格式校验（64 位小写或大写十六进制字符）
const SHA256_HEX_PATTERN = /^[0-9a-f]{64}$/i;

// GitHub Draft Release 临时资产链接特征（正式发布后会失效返回 404）
const DRAFT_UNTAGGED_URL_PATTERN = /\/releases\/download\/untagged-/i;

const HELP_TEXT = `用法:
  node scripts/generate-updater-manifests.mjs \\
    --version <version> \\
    --assets-json <path> \\
    --sigs-dir <dir> \\
    --android-meta <path> \\
    --out-dir <dir> \\
    [--download-base-url <url>] \\
    [--pub-date <iso8601>] \\
    [--notes-file <path>]

说明:
  确定性生成桌面端 latest.json 与 Android 端 android-latest.json 更新清单。
  任一必需安装包、.sig 签名或 Android 元数据字段缺失时将以非零退出码终止。
`;

/**
 * 规范化版本号（去除可选前导 v）。
 */
function normalizeVersion(version) {
  if (typeof version !== 'string' || !version.trim()) {
    throw new Error('缺少必需的版本号 (--version)');
  }
  const trimmed = version.trim();
  return trimmed.startsWith('v') ? trimmed.slice(1) : trimmed;
}

/**
 * 规范化 GitHub Release 资产数组，提取文件名与下载链接。
 */
function normalizeAssets(rawAssets) {
  const list = Array.isArray(rawAssets) ? rawAssets : rawAssets?.assets;
  if (!Array.isArray(list)) {
    throw new Error('Release 资产列表必须为数组或包含 assets 数组的对象');
  }
  return list
    .filter((item) => item && typeof item.name === 'string')
    .map((item) => ({
      name: item.name,
      url:
        typeof item.url === 'string' && item.url.trim()
          ? item.url.trim()
          : typeof item.browser_download_url === 'string'
            ? item.browser_download_url.trim()
            : '',
    }));
}

/**
 * 解析资产正式下载链接：优先使用显式传入的正式 tag 基础地址，并拦截 Draft 临时链接。
 */
function resolveAssetDownloadUrl(asset, downloadBaseUrl = '') {
  const trimmedBase =
    typeof downloadBaseUrl === 'string' ? downloadBaseUrl.trim().replace(/\/+$/, '') : '';
  if (trimmedBase) {
    return {
      url: `${trimmedBase}/${encodeURIComponent(asset.name)}`,
      error: null,
    };
  }
  if (!asset.url) {
    return { url: '', error: `资产缺少下载 URL: ${asset.name}` };
  }
  if (DRAFT_UNTAGGED_URL_PATTERN.test(asset.url)) {
    return {
      url: '',
      error: `检测到 Draft Release 临时下载链接（正式发布后会失效），请通过 --download-base-url 指定正式 tag 地址: ${asset.url}`,
    };
  }
  return { url: asset.url, error: null };
}

/**
 * 从资产集合中查找唯一的匹配资产，缺失、存在歧义或链接无效时抛出明确错误。
 */
function findUniqueAsset(assets, predicate, label, downloadBaseUrl = '') {
  const matches = assets.filter((asset) => predicate(asset.name));
  if (matches.length === 0) {
    return { asset: null, error: `缺少必需资产: ${label}` };
  }
  if (matches.length > 1) {
    const names = matches.map((m) => m.name).join(', ');
    return { asset: null, error: `资产匹配不唯一 (${label}): ${names}` };
  }
  const resolved = resolveAssetDownloadUrl(matches[0], downloadBaseUrl);
  if (resolved.error) {
    return { asset: null, error: resolved.error };
  }
  return { asset: { ...matches[0], url: resolved.url }, error: null };
}

/**
 * 生成桌面端 Tauri v2 标准 latest.json 清单对象。
 */
export function generateDesktopManifest({
  version,
  notes = '',
  pubDate = new Date().toISOString(),
  assets,
  signatures,
  downloadBaseUrl = '',
}) {
  const normalizedVersion = normalizeVersion(version);
  const normalizedAssets = normalizeAssets(assets);
  const sigMap = signatures instanceof Map ? signatures : new Map(Object.entries(signatures || {}));
  const errors = [];
  const platforms = {};

  for (const rule of DESKTOP_PLATFORM_RULES) {
    const { asset, error } = findUniqueAsset(
      normalizedAssets,
      rule.match,
      rule.label,
      downloadBaseUrl,
    );
    if (error) {
      errors.push(error);
      continue;
    }

    const sigName = `${asset.name}.sig`;
    const hasSigAsset = normalizedAssets.some((item) => item.name === sigName);
    if (!hasSigAsset) {
      errors.push(`缺少必需签名资产: ${sigName} (${rule.key})`);
      continue;
    }

    const rawSignature = sigMap.get(sigName);
    const signature = typeof rawSignature === 'string' ? rawSignature.trim() : '';
    if (!signature) {
      errors.push(`缺少或空的签名内容: ${sigName} (${rule.key})`);
      continue;
    }

    platforms[rule.key] = {
      signature,
      url: asset.url,
    };
  }

  if (errors.length > 0) {
    throw new Error(`生成 latest.json 失败:\n  - ${errors.join('\n  - ')}`);
  }

  return {
    version: normalizedVersion,
    notes: typeof notes === 'string' ? notes : '',
    pub_date: pubDate,
    platforms,
  };
}

/**
 * 生成 Android 端 android-latest.json 清单对象。
 */
export function generateAndroidManifest({
  version,
  notes = '',
  pubDate = new Date().toISOString(),
  assets,
  androidMeta,
  downloadBaseUrl = '',
}) {
  const normalizedVersion = normalizeVersion(version);
  const normalizedAssets = normalizeAssets(assets);
  const errors = [];

  if (!androidMeta || typeof androidMeta !== 'object') {
    throw new Error('生成 android-latest.json 失败:\n  - 缺少 Android 元数据 (android-meta.json)');
  }

  const versionCode = Number(androidMeta.versionCode);
  if (!Number.isInteger(versionCode) || versionCode <= 0) {
    errors.push(`无效或缺失的 Android versionCode: ${String(androidMeta.versionCode)}`);
  }

  const sha256 = typeof androidMeta.sha256 === 'string' ? androidMeta.sha256.trim().toLowerCase() : '';
  if (!SHA256_HEX_PATTERN.test(sha256)) {
    errors.push(`无效或缺失的 Android sha256: ${String(androidMeta.sha256)}`);
  }

  const size = Number(androidMeta.size);
  if (!Number.isInteger(size) || size <= 0) {
    errors.push(`无效或缺失的 Android APK size: ${String(androidMeta.size)}`);
  }

  const apkName = typeof androidMeta.apkName === 'string' ? androidMeta.apkName.trim() : '';
  let apkAsset = null;
  if (!apkName) {
    errors.push('缺少 Android 元数据字段: apkName');
  } else {
    const found = findUniqueAsset(
      normalizedAssets,
      (name) => name === apkName,
      `Android APK (${apkName})`,
      downloadBaseUrl,
    );
    if (found.error) {
      errors.push(found.error);
    } else {
      apkAsset = found.asset;
    }
  }

  if (errors.length > 0) {
    throw new Error(`生成 android-latest.json 失败:\n  - ${errors.join('\n  - ')}`);
  }

  return {
    version: normalizedVersion,
    versionCode,
    notes: typeof notes === 'string' ? notes : '',
    pub_date: pubDate,
    url: apkAsset.url,
    sha256,
    size,
  };
}

/**
 * 从目录加载所有 .sig 文件内容映射（键为文件名）。
 */
function loadSignaturesFromDir(sigsDir) {
  if (!fs.existsSync(sigsDir) || !fs.statSync(sigsDir).isDirectory()) {
    throw new Error(`签名目录不存在: ${sigsDir}`);
  }
  const signatures = {};
  for (const entry of fs.readdirSync(sigsDir)) {
    if (entry.endsWith('.sig')) {
      signatures[entry] = fs.readFileSync(path.join(sigsDir, entry), 'utf8');
    }
  }
  return signatures;
}

/**
 * 读取输入文件并同时生成桌面端与 Android 端清单对象。
 */
export function generateUpdaterManifests({
  version,
  notes = '',
  pubDate = new Date().toISOString(),
  assets,
  signatures,
  androidMeta,
  downloadBaseUrl = '',
}) {
  return {
    latest: generateDesktopManifest({
      version,
      notes,
      pubDate,
      assets,
      signatures,
      downloadBaseUrl,
    }),
    androidLatest: generateAndroidManifest({
      version,
      notes,
      pubDate,
      assets,
      androidMeta,
      downloadBaseUrl,
    }),
  };
}

/**
 * 解析 CLI 参数。
 */
function parseArgs(argv) {
  const options = {
    help: false,
    version: '',
    pubDate: new Date().toISOString(),
    notesFile: '',
    assetsJson: '',
    sigsDir: '',
    androidMeta: '',
    downloadBaseUrl: '',
    outDir: '',
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      options.help = true;
      return options;
    }
    const next = argv[i + 1];
    const valueFlagMap = {
      '--version': 'version',
      '--tag': 'version',
      '--pub-date': 'pubDate',
      '--notes-file': 'notesFile',
      '--assets-json': 'assetsJson',
      '--sigs-dir': 'sigsDir',
      '--android-meta': 'androidMeta',
      '--download-base-url': 'downloadBaseUrl',
      '--out-dir': 'outDir',
    };
    const field = valueFlagMap[arg];
    if (!field) {
      throw new Error(`未知参数: ${arg}`);
    }
    if (!next) {
      throw new Error(`参数 ${arg} 缺少值`);
    }
    options[field] = next;
    i += 1;
  }

  const missing = [];
  if (!options.version) missing.push('--version');
  if (!options.assetsJson) missing.push('--assets-json');
  if (!options.sigsDir) missing.push('--sigs-dir');
  if (!options.androidMeta) missing.push('--android-meta');
  if (!options.outDir) missing.push('--out-dir');
  if (missing.length > 0) {
    throw new Error(`缺少必需参数: ${missing.join(', ')}\n\n${HELP_TEXT}`);
  }

  return options;
}

/**
 * 判断当前模块是否作为 CLI 入口直接执行。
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
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(HELP_TEXT);
    return;
  }

  const assetsRaw = JSON.parse(fs.readFileSync(path.resolve(options.assetsJson), 'utf8'));
  const notes = options.notesFile
    ? fs.readFileSync(path.resolve(options.notesFile), 'utf8')
    : typeof assetsRaw?.body === 'string'
      ? assetsRaw.body
      : '';
  const signatures = loadSignaturesFromDir(path.resolve(options.sigsDir));
  const androidMeta = JSON.parse(fs.readFileSync(path.resolve(options.androidMeta), 'utf8'));

  const { latest, androidLatest } = generateUpdaterManifests({
    version: options.version,
    notes,
    pubDate: options.pubDate,
    assets: assetsRaw,
    signatures,
    androidMeta,
    downloadBaseUrl: options.downloadBaseUrl,
  });

  const outDir = path.resolve(options.outDir);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'latest.json'), `${JSON.stringify(latest, null, 2)}\n`, 'utf8');
  fs.writeFileSync(
    path.join(outDir, 'android-latest.json'),
    `${JSON.stringify(androidLatest, null, 2)}\n`,
    'utf8',
  );

  console.log(`已生成更新清单: ${path.join(outDir, 'latest.json')}, ${path.join(outDir, 'android-latest.json')}`);
}

if (isDirectExecution()) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
