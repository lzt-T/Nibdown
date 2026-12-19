import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  generateAndroidManifest,
  generateDesktopManifest,
  generateUpdaterManifests,
} from './generate-updater-manifests.mjs';

const SCRIPT_PATH = resolve(process.cwd(), 'scripts/generate-updater-manifests.mjs');
const SAMPLE_SHA256 = 'a'.repeat(64);
const SAMPLE_PUB_DATE = '2026-12-20T08:00:00Z';
const tempDirs = [];

/**
 * 构建包含四端桌面安装包、签名及 Android APK 的完整资产夹具。
 */
function createSampleAssets() {
  return [
    {
      name: 'Nibdown_0.2.0_x64-setup.exe',
      url: 'https://github.com/lzt-T/Nibdown/releases/download/v0.2.0/Nibdown_0.2.0_x64-setup.exe',
    },
    {
      name: 'Nibdown_0.2.0_x64-setup.exe.sig',
      url: 'https://github.com/lzt-T/Nibdown/releases/download/v0.2.0/Nibdown_0.2.0_x64-setup.exe.sig',
    },
    {
      name: 'Nibdown_aarch64.app.tar.gz',
      url: 'https://github.com/lzt-T/Nibdown/releases/download/v0.2.0/Nibdown_aarch64.app.tar.gz',
    },
    {
      name: 'Nibdown_aarch64.app.tar.gz.sig',
      url: 'https://github.com/lzt-T/Nibdown/releases/download/v0.2.0/Nibdown_aarch64.app.tar.gz.sig',
    },
    {
      name: 'Nibdown_x64.app.tar.gz',
      url: 'https://github.com/lzt-T/Nibdown/releases/download/v0.2.0/Nibdown_x64.app.tar.gz',
    },
    {
      name: 'Nibdown_x64.app.tar.gz.sig',
      url: 'https://github.com/lzt-T/Nibdown/releases/download/v0.2.0/Nibdown_x64.app.tar.gz.sig',
    },
    {
      name: 'Nibdown_0.2.0_amd64.AppImage',
      url: 'https://github.com/lzt-T/Nibdown/releases/download/v0.2.0/Nibdown_0.2.0_amd64.AppImage',
    },
    {
      name: 'Nibdown_0.2.0_amd64.AppImage.sig',
      url: 'https://github.com/lzt-T/Nibdown/releases/download/v0.2.0/Nibdown_0.2.0_amd64.AppImage.sig',
    },
    {
      name: 'Nibdown_0.2.0_android_universal.apk',
      url: 'https://github.com/lzt-T/Nibdown/releases/download/v0.2.0/Nibdown_0.2.0_android_universal.apk',
    },
  ];
}

/**
 * 构建完整桌面端签名内容映射。
 */
function createSampleSignatures() {
  return {
    'Nibdown_0.2.0_x64-setup.exe.sig': 'sig-win\n',
    'Nibdown_aarch64.app.tar.gz.sig': 'sig-mac-arm\n',
    'Nibdown_x64.app.tar.gz.sig': 'sig-mac-intel\n',
    'Nibdown_0.2.0_amd64.AppImage.sig': 'sig-linux\n',
  };
}

/**
 * 创建临时 CLI 输入目录夹具。
 */
function createTempFixture() {
  const dir = mkdtempSync(join(tmpdir(), 'nibdown-updater-manifests-'));
  tempDirs.push(dir);
  const sigsDir = join(dir, 'sigs');
  const outDir = join(dir, 'out');
  mkdirSync(sigsDir, { recursive: true });

  writeFileSync(
    join(dir, 'release.json'),
    JSON.stringify({ body: '## Notes\n- Added auto-update', assets: createSampleAssets() }),
    'utf8',
  );
  for (const [name, content] of Object.entries(createSampleSignatures())) {
    writeFileSync(join(sigsDir, name), content, 'utf8');
  }
  writeFileSync(
    join(dir, 'android-meta.json'),
    JSON.stringify({
      version: '0.2.0',
      versionCode: 2000,
      sha256: SAMPLE_SHA256.toUpperCase(),
      size: 12345678,
      apkName: 'Nibdown_0.2.0_android_universal.apk',
    }),
    'utf8',
  );

  return { dir, sigsDir, outDir };
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('generate-updater-manifests', () => {
  it('确定性生成桌面端 latest.json 与 Android android-latest.json 且 macOS 双架构不冲突', () => {
    const { latest, androidLatest } = generateUpdaterManifests({
      version: 'v0.2.0',
      notes: 'Release notes',
      pubDate: SAMPLE_PUB_DATE,
      assets: createSampleAssets(),
      signatures: createSampleSignatures(),
      androidMeta: {
        version: '0.2.0',
        versionCode: 2000,
        sha256: SAMPLE_SHA256.toUpperCase(),
        size: 12345678,
        apkName: 'Nibdown_0.2.0_android_universal.apk',
      },
    });

    expect(latest.version).toBe('0.2.0');
    expect(latest.pub_date).toBe(SAMPLE_PUB_DATE);
    expect(Object.keys(latest.platforms).sort()).toEqual([
      'darwin-aarch64',
      'darwin-x86_64',
      'linux-x86_64',
      'windows-x86_64',
    ]);
    expect(latest.platforms['darwin-aarch64']).toEqual({
      signature: 'sig-mac-arm',
      url: 'https://github.com/lzt-T/Nibdown/releases/download/v0.2.0/Nibdown_aarch64.app.tar.gz',
    });
    expect(latest.platforms['darwin-x86_64']).toEqual({
      signature: 'sig-mac-intel',
      url: 'https://github.com/lzt-T/Nibdown/releases/download/v0.2.0/Nibdown_x64.app.tar.gz',
    });

    expect(androidLatest).toEqual({
      version: '0.2.0',
      versionCode: 2000,
      notes: 'Release notes',
      pub_date: SAMPLE_PUB_DATE,
      url: 'https://github.com/lzt-T/Nibdown/releases/download/v0.2.0/Nibdown_0.2.0_android_universal.apk',
      sha256: SAMPLE_SHA256,
      size: 12345678,
    });
  });

  it('缺失任一桌面端 .sig 资产或签名内容时抛出明确错误', () => {
    const assetsWithoutSig = createSampleAssets().filter(
      (item) => item.name !== 'Nibdown_0.2.0_amd64.AppImage.sig',
    );
    expect(() =>
      generateDesktopManifest({
        version: '0.2.0',
        pubDate: SAMPLE_PUB_DATE,
        assets: assetsWithoutSig,
        signatures: createSampleSignatures(),
      }),
    ).toThrow(/Nibdown_0\.2\.0_amd64\.AppImage\.sig/);

    const sigsWithEmpty = {
      ...createSampleSignatures(),
      'Nibdown_0.2.0_x64-setup.exe.sig': '   ',
    };
    expect(() =>
      generateDesktopManifest({
        version: '0.2.0',
        pubDate: SAMPLE_PUB_DATE,
        assets: createSampleAssets(),
        signatures: sigsWithEmpty,
      }),
    ).toThrow(/Nibdown_0\.2\.0_x64-setup\.exe\.sig/);
  });

  it('缺失平台安装包时抛出包含缺失平台说明的错误', () => {
    const assetsWithoutWin = createSampleAssets().filter(
      (item) => !item.name.endsWith('-setup.exe'),
    );
    expect(() =>
      generateDesktopManifest({
        version: '0.2.0',
        pubDate: SAMPLE_PUB_DATE,
        assets: assetsWithoutWin,
        signatures: createSampleSignatures(),
      }),
    ).toThrow(/Windows x64 NSIS/);
  });

  it('缺失或非法 Android 元数据时抛出明确错误', () => {
    expect(() =>
      generateAndroidManifest({
        version: '0.2.0',
        pubDate: SAMPLE_PUB_DATE,
        assets: createSampleAssets(),
        androidMeta: null,
      }),
    ).toThrow(/android-meta\.json/);

    expect(() =>
      generateAndroidManifest({
        version: '0.2.0',
        pubDate: SAMPLE_PUB_DATE,
        assets: createSampleAssets(),
        androidMeta: {
          versionCode: 0,
          sha256: 'bad-hash',
          size: -1,
          apkName: 'missing.apk',
        },
      }),
    ).toThrow(/versionCode[\s\S]*sha256[\s\S]*size[\s\S]*missing\.apk/);
  });

  it('CLI 支持重复执行幂等覆盖输出清单', () => {
    const { dir, sigsDir, outDir } = createTempFixture();
    const args = [
      SCRIPT_PATH,
      '--version',
      'v0.2.0',
      '--pub-date',
      SAMPLE_PUB_DATE,
      '--assets-json',
      join(dir, 'release.json'),
      '--sigs-dir',
      sigsDir,
      '--android-meta',
      join(dir, 'android-meta.json'),
      '--out-dir',
      outDir,
    ];

    execFileSync(process.execPath, args, { encoding: 'utf8' });
    const firstLatest = readFileSync(join(outDir, 'latest.json'), 'utf8');
    const firstAndroid = readFileSync(join(outDir, 'android-latest.json'), 'utf8');

    execFileSync(process.execPath, args, { encoding: 'utf8' });
    expect(readFileSync(join(outDir, 'latest.json'), 'utf8')).toBe(firstLatest);
    expect(readFileSync(join(outDir, 'android-latest.json'), 'utf8')).toBe(firstAndroid);
    expect(JSON.parse(firstLatest).notes).toContain('Added auto-update');
  });

  it('传入 downloadBaseUrl 时将 Draft 临时链接改写为正式 tag 下载链接（含 CLI）', () => {
    const draftAssets = createSampleAssets().map((item) => ({
      ...item,
      url: item.url.replace('/v0.2.0/', '/untagged-de01adf7363f742a9b19/'),
    }));
    const downloadBaseUrl = 'https://github.com/lzt-T/Nibdown/releases/download/v0.3.0/';

    const { latest, androidLatest } = generateUpdaterManifests({
      version: 'v0.3.0',
      notes: 'Release notes',
      pubDate: SAMPLE_PUB_DATE,
      assets: draftAssets,
      signatures: createSampleSignatures(),
      androidMeta: {
        version: '0.3.0',
        versionCode: 3000,
        sha256: SAMPLE_SHA256,
        size: 12345678,
        apkName: 'Nibdown_0.2.0_android_universal.apk',
      },
      downloadBaseUrl,
    });

    for (const entry of Object.values(latest.platforms)) {
      expect(entry.url).toContain('/releases/download/v0.3.0/');
      expect(entry.url).not.toContain('untagged-');
    }
    expect(latest.platforms['windows-x86_64'].url).toBe(
      'https://github.com/lzt-T/Nibdown/releases/download/v0.3.0/Nibdown_0.2.0_x64-setup.exe',
    );
    expect(androidLatest.url).toBe(
      'https://github.com/lzt-T/Nibdown/releases/download/v0.3.0/Nibdown_0.2.0_android_universal.apk',
    );

    const { dir, sigsDir, outDir } = createTempFixture();
    writeFileSync(
      join(dir, 'release.json'),
      JSON.stringify({ body: 'Draft release', assets: draftAssets }),
      'utf8',
    );
    execFileSync(
      process.execPath,
      [
        SCRIPT_PATH,
        '--version',
        'v0.3.0',
        '--pub-date',
        SAMPLE_PUB_DATE,
        '--assets-json',
        join(dir, 'release.json'),
        '--sigs-dir',
        sigsDir,
        '--android-meta',
        join(dir, 'android-meta.json'),
        '--download-base-url',
        downloadBaseUrl,
        '--out-dir',
        outDir,
      ],
      { encoding: 'utf8' },
    );

    const cliLatest = JSON.parse(readFileSync(join(outDir, 'latest.json'), 'utf8'));
    const cliAndroid = JSON.parse(readFileSync(join(outDir, 'android-latest.json'), 'utf8'));
    for (const entry of Object.values(cliLatest.platforms)) {
      expect(entry.url).toContain('/releases/download/v0.3.0/');
      expect(entry.url).not.toContain('untagged-');
    }
    expect(cliAndroid.url).toBe(
      'https://github.com/lzt-T/Nibdown/releases/download/v0.3.0/Nibdown_0.2.0_android_universal.apk',
    );
  });

  it('未传 downloadBaseUrl 且遇到 Draft untagged 临时链接时拒绝生成清单', () => {
    const draftAssets = createSampleAssets().map((item) => ({
      ...item,
      url: item.url.replace('/v0.2.0/', '/untagged-de01adf7363f742a9b19/'),
    }));

    expect(() =>
      generateDesktopManifest({
        version: '0.3.0',
        pubDate: SAMPLE_PUB_DATE,
        assets: draftAssets,
        signatures: createSampleSignatures(),
      }),
    ).toThrow(/Draft Release/);

    expect(() =>
      generateAndroidManifest({
        version: '0.3.0',
        pubDate: SAMPLE_PUB_DATE,
        assets: draftAssets,
        androidMeta: {
          version: '0.3.0',
          versionCode: 3000,
          sha256: SAMPLE_SHA256,
          size: 12345678,
          apkName: 'Nibdown_0.2.0_android_universal.apk',
        },
      }),
    ).toThrow(/Draft Release/);
  });
});
