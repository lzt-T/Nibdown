import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
// @ts-expect-error 纯 Node ESM 脚本未附带独立类型声明文件
import { checkVersions, normalizeVersion, readCargoPackageVersion, syncVersions, updateCargoPackageVersion } from '../../scripts/version-sync.mjs';

const SCRIPT_PATH = resolve(process.cwd(), 'scripts/version-sync.mjs');
const tempDirs: string[] = [];

/**
 * 创建包含三份版本清单文件的临时项目夹具目录。
 */
function createFixture(versions: { pkg: string; tauri: string; cargo: string }): string {
  const dir = mkdtempSync(join(tmpdir(), 'nibdown-version-sync-'));
  tempDirs.push(dir);
  mkdirSync(join(dir, 'src-tauri'), { recursive: true });

  writeFileSync(
    join(dir, 'package.json'),
    `${JSON.stringify({ name: 'nibdown', version: versions.pkg }, null, 2)}\n`,
    'utf8',
  );
  writeFileSync(
    join(dir, 'src-tauri/tauri.conf.json'),
    `${JSON.stringify({ productName: 'Nibdown', version: versions.tauri }, null, 2)}\n`,
    'utf8',
  );
  writeFileSync(
    join(dir, 'src-tauri/Cargo.toml'),
    [
      '[package]',
      'name = "nibdown"',
      `version = "${versions.cargo}"`,
      'edition = "2021"',
      '',
      '[build-dependencies]',
      'tauri-build = { version = "2", features = [] }',
      '',
      '[dependencies]',
      'serde = { version = "1", features = ["derive"] }',
      'version = "0.1.0"',
      '',
    ].join('\n'),
    'utf8',
  );

  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('version-sync', () => {
  it('正常校验一致的正式版与预发布 tag', () => {
    const stableDir = createFixture({ pkg: '0.1.0', tauri: '0.1.0', cargo: '0.1.0' });
    expect(checkVersions('v0.1.0', stableDir).ok).toBe(true);

    const preDir = createFixture({
      pkg: '0.2.0-beta.1',
      tauri: '0.2.0-beta.1',
      cargo: '0.2.0-beta.1',
    });
    const result = checkVersions('v0.2.0-beta.1', preDir);
    expect(result.ok).toBe(true);
    expect(result.expected).toBe('0.2.0-beta.1');
  });

  it('任一清单版本不一致时返回失败并列出差异', () => {
    const dir = createFixture({ pkg: '0.1.0', tauri: '0.1.1', cargo: '0.0.9' });
    const result = checkVersions('v0.1.0', dir);
    expect(result.ok).toBe(false);
    expect(result.mismatches).toEqual([
      { file: 'src-tauri/tauri.conf.json', actual: '0.1.1', expected: '0.1.0' },
      { file: 'src-tauri/Cargo.toml', actual: '0.0.9', expected: '0.1.0' },
    ]);
  });

  it('拒绝非法语义化版本号', () => {
    expect(() => normalizeVersion('release-1')).toThrow();
    expect(() => normalizeVersion('v01.0.0')).toThrow();

    const dir = createFixture({ pkg: '0.1.0', tauri: '0.1.0', cargo: '0.1.0' });
    expect(() => syncVersions('not-semver', dir)).toThrow();
  });

  it('同步版本号时仅修改 [package].version 而不影响依赖节', () => {
    const dir = createFixture({ pkg: '0.1.0', tauri: '0.1.0', cargo: '0.1.0' });
    const updated = syncVersions('v0.3.0-rc.2', dir);
    expect(updated).toBe('0.3.0-rc.2');
    expect(checkVersions('v0.3.0-rc.2', dir).ok).toBe(true);

    const cargo = readFileSync(join(dir, 'src-tauri/Cargo.toml'), 'utf8');
    expect(readCargoPackageVersion(cargo)).toBe('0.3.0-rc.2');
    expect(cargo).toContain('tauri-build = { version = "2", features = [] }');
    expect(cargo).toContain('serde = { version = "1", features = ["derive"] }');
    expect(cargo).toContain('\nversion = "0.1.0"\n');
  });

  it('保留 Cargo.toml 的 CRLF 行尾', () => {
    const raw = '[package]\r\nname = "nibdown"\r\nversion = "0.1.0"\r\n[dependencies]\r\nserde = { version = "1" }\r\n';
    const next = updateCargoPackageVersion(raw, '0.2.0');
    expect(next).toBe('[package]\r\nname = "nibdown"\r\nversion = "0.2.0"\r\n[dependencies]\r\nserde = { version = "1" }\r\n');
  });

  it('CLI --check 在一致时退出 0，不一致时退出非 0', () => {
    const okDir = createFixture({ pkg: '0.1.0', tauri: '0.1.0', cargo: '0.1.0' });
    const output = execFileSync(process.execPath, [SCRIPT_PATH, '--check', 'v0.1.0', '--root', okDir], {
      encoding: 'utf8',
    });
    expect(output).toContain('0.1.0');

    const badDir = createFixture({ pkg: '0.1.0', tauri: '0.1.0', cargo: '0.1.2' });
    let exitCode = 0;
    try {
      execFileSync(process.execPath, [SCRIPT_PATH, '--check', 'v0.1.0', '--root', badDir], {
        encoding: 'utf8',
        stdio: 'pipe',
      });
    } catch (error) {
      exitCode = (error as { status?: number }).status ?? 1;
    }
    expect(exitCode).toBe(1);
  });
});
