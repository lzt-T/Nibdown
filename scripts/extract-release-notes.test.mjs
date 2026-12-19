import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  buildFallbackNotesFromCommits,
  composeReleaseNotes,
  extractChangelogSection,
  formatUpdaterNotes,
} from './extract-release-notes.mjs';

const SCRIPT_PATH = resolve(process.cwd(), 'scripts/extract-release-notes.mjs');
const tempDirs = [];

/**
 * 创建带临时 git 提交历史与两个 Tag 的测试仓库夹具。
 */
function createGitRepoFixture({ includeV020Changelog }) {
  const dir = mkdtempSync(join(tmpdir(), 'nibdown-release-notes-'));
  tempDirs.push(dir);

  const runGit = (...args) => execFileSync(
    'git',
    ['-c', 'user.name=Test User', '-c', 'user.email=test@example.com', ...args],
    { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  );

  runGit('init');
  writeFileSync(
    join(dir, 'CHANGELOG.md'),
    [
      '# 更新日志',
      '',
      '## [0.1.0] - 2026-12-01',
      '',
      '### 新增功能',
      '- 初始版本。',
      '',
    ].join('\n'),
    'utf8',
  );
  runGit('add', '.');
  runGit('commit', '-m', 'feat: 初始化项目');
  runGit('tag', 'v0.1.0');

  writeFileSync(join(dir, 'feature.txt'), 'feat\n', 'utf8');
  runGit('add', 'feature.txt');
  runGit('commit', '-m', 'feat: 支持导出 PDF');

  writeFileSync(join(dir, 'fix.txt'), 'fix\n', 'utf8');
  runGit('add', 'fix.txt');
  runGit('commit', '-m', 'fix(updater): 修复更新链接失效');

  writeFileSync(join(dir, 'test.txt'), 'test\n', 'utf8');
  runGit('add', 'test.txt');
  runGit('commit', '-m', 'test: 补充发布说明测试');

  if (includeV020Changelog) {
    writeFileSync(
      join(dir, 'CHANGELOG.md'),
      [
        '# 更新日志',
        '',
        '## [0.2.0] - 2026-12-20',
        '',
        '### 新增功能',
        '- **支持导出 PDF**：可将当前文档导出为 PDF 文件。',
        '',
        '### 问题修复',
        '- 修复 `latest.json` 下载链接失效问题。',
        '',
        '## [0.1.0] - 2026-12-01',
        '',
        '### 新增功能',
        '- 初始版本。',
        '',
      ].join('\n'),
      'utf8',
    );
    runGit('add', 'CHANGELOG.md');
  }

  runGit('commit', '--allow-empty', '-m', 'chore: release v0.2.0');
  runGit('tag', 'v0.2.0');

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

describe('extractChangelogSection', () => {
  it('提取带方括号与日期的标准版本段落', () => {
    const content = [
      '# 更新日志',
      '',
      '## [0.3.1] - 2026-12-20',
      '',
      '### 优化与改进',
      '- 抽屉动画更流畅。',
      '',
      '## [0.3.0] - 2026-12-19',
      '- 旧版本内容。',
    ].join('\n');

    expect(extractChangelogSection(content, '0.3.1')).toBe(
      '### 优化与改进\n- 抽屉动画更流畅。',
    );
    expect(extractChangelogSection(content, 'v0.3.1')).toBe(
      '### 优化与改进\n- 抽屉动画更流畅。',
    );
  });

  it('兼容无方括号、无日期标题与预发布版本号', () => {
    const content = [
      '## 0.4.0-beta.1',
      '- 预发布体验版。',
      '',
      '## v0.3.0',
      '- 正式版。',
    ].join('\n');

    expect(extractChangelogSection(content, '0.4.0-beta.1')).toBe('- 预发布体验版。');
    expect(extractChangelogSection(content, '0.3.0')).toBe('- 正式版。');
  });

  it('版本不存在或段落为空时返回 null', () => {
    const content = [
      '## [0.3.1] - 2026-12-20',
      '',
      '## [0.3.0] - 2026-12-19',
      '- 内容',
    ].join('\n');

    expect(extractChangelogSection(content, '0.3.1')).toBeNull();
    expect(extractChangelogSection(content, '9.9.9')).toBeNull();
  });
});

describe('buildFallbackNotesFromCommits', () => {
  it('按用户可见分类分组并过滤发版、测试与合并提交', () => {
    const notes = buildFallbackNotesFromCommits([
      'Merge pull request #12 from demo/branch',
      'chore: release v0.3.1',
      'test: 补充单元测试',
      'docs: 更新 README',
      'feat: 支持大纲导航',
      'perf(drawer): 优化抽屉动画',
      'refactor: 拆分样式文件',
      'fix: 修复更新链接',
    ]);

    expect(notes).toBe(
      [
        '### 新增功能',
        '- 支持大纲导航',
        '',
        '### 优化与改进',
        '- 优化抽屉动画',
        '- 拆分样式文件',
        '',
        '### 问题修复',
        '- 修复更新链接',
      ].join('\n'),
    );
  });

  it('仅剩非用户可见提交时兜底归入其他变更', () => {
    const notes = buildFallbackNotesFromCommits([
      'chore: release v0.3.1',
      'build: 升级构建工具',
      '更新文档说明',
    ]);

    expect(notes).toBe('### 其他变更\n- 升级构建工具\n- 更新文档说明');
  });

  it('无可用提交时返回默认维护文案', () => {
    expect(buildFallbackNotesFromCommits(['chore: release v0.3.1'])).toBe(
      '常规维护与稳定性改进。',
    );
  });
});

describe('composeReleaseNotes 与 formatUpdaterNotes', () => {
  it('按需追加 Full Changelog 链接且避免重复', () => {
    const composed = composeReleaseNotes({
      body: '### 问题修复\n- 修复问题',
      repo: 'lzt-T/Nibdown',
      previousTag: 'v0.3.0',
      currentTag: 'v0.3.1',
    });
    expect(composed).toBe(
      '### 问题修复\n- 修复问题\n\n**Full Changelog**: https://github.com/lzt-T/Nibdown/compare/v0.3.0...v0.3.1\n',
    );

    const deduplicated = composeReleaseNotes({
      body: composed,
      repo: 'lzt-T/Nibdown',
      previousTag: 'v0.3.0',
      currentTag: 'v0.3.1',
    });
    expect(deduplicated.match(/Full Changelog/g)?.length).toBe(1);
  });

  it('纯文本更新说明去除 Markdown 标记与对比链接', () => {
    const markdown = [
      '### 优化与改进',
      '- **抽屉更流畅**：详见 [说明](https://example.com) 与 `latest.json`。',
      '',
      '**Full Changelog**: https://github.com/lzt-T/Nibdown/compare/v0.3.0...v0.3.1',
    ].join('\n');

    expect(formatUpdaterNotes(markdown)).toBe(
      '优化与改进\n- 抽屉更流畅：详见 说明 与 latest.json。',
    );
  });
});

describe('CLI 端到端', () => {
  it('CHANGELOG 包含目标版本时优先提取并同时输出两份文件', () => {
    const repoDir = createGitRepoFixture({ includeV020Changelog: true });
    const releaseOut = join(repoDir, 'out/release-notes.md');
    const updaterOut = join(repoDir, 'out/updater-notes.txt');

    execFileSync(
      process.execPath,
      [
        SCRIPT_PATH,
        '--tag',
        'v0.2.0',
        '--cwd',
        repoDir,
        '--repo',
        'lzt-T/Nibdown',
        '--release-notes-out',
        releaseOut,
        '--updater-notes-out',
        updaterOut,
      ],
      { encoding: 'utf8' },
    );

    const releaseNotes = readFileSync(releaseOut, 'utf8');
    const updaterNotes = readFileSync(updaterOut, 'utf8');

    expect(releaseNotes).toContain('**支持导出 PDF**：可将当前文档导出为 PDF 文件。');
    expect(releaseNotes).toContain(
      '**Full Changelog**: https://github.com/lzt-T/Nibdown/compare/v0.1.0...v0.2.0',
    );
    expect(updaterNotes).toBe(
      '新增功能\n- 支持导出 PDF：可将当前文档导出为 PDF 文件。\n\n问题修复\n- 修复 latest.json 下载链接失效问题。',
    );
  });

  it('CHANGELOG 缺失目标版本时自动按 commit 兜底且退出码为 0', () => {
    const repoDir = createGitRepoFixture({ includeV020Changelog: false });
    const releaseOut = join(repoDir, 'out/release-notes.md');
    const updaterOut = join(repoDir, 'out/updater-notes.txt');

    execFileSync(
      process.execPath,
      [
        SCRIPT_PATH,
        '--tag',
        'v0.2.0',
        '--cwd',
        repoDir,
        '--repo',
        'lzt-T/Nibdown',
        '--release-notes-out',
        releaseOut,
        '--updater-notes-out',
        updaterOut,
      ],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    );

    const releaseNotes = readFileSync(releaseOut, 'utf8');
    const updaterNotes = readFileSync(updaterOut, 'utf8');

    expect(releaseNotes).toContain('### 新增功能\n- 支持导出 PDF');
    expect(releaseNotes).toContain('### 问题修复\n- 修复更新链接失效');
    expect(releaseNotes).not.toContain('补充发布说明测试');
    expect(releaseNotes).not.toContain('release v0.2.0');
    expect(releaseNotes).toContain(
      '**Full Changelog**: https://github.com/lzt-T/Nibdown/compare/v0.1.0...v0.2.0',
    );
    expect(updaterNotes).toBe(
      '新增功能\n- 支持导出 PDF\n\n问题修复\n- 修复更新链接失效',
    );
  });
});
