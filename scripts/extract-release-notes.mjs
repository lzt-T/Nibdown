import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

// Conventional Commit 类型到中文发布说明分组标题的映射表
const COMMIT_CATEGORY_MAP = {
  feat: '新增功能',
  perf: '优化与改进',
  refactor: '优化与改进',
  fix: '问题修复',
};

// 发布说明分组输出顺序
const CATEGORY_ORDER = ['新增功能', '优化与改进', '问题修复', '其他变更'];

// 当存在用户可见分类时自动忽略的非用户向提交类型
const IGNORED_COMMIT_TYPES = new Set(['chore', 'test', 'ci', 'docs', 'style', 'build']);

// 发版提交（如 chore: release v0.3.1）匹配规则
const RELEASE_BUMP_PATTERN = /^chore(?:\([^)]*\))?:\s*release\b/i;

// 语义化版本 Tag 匹配规则（用于筛选上一版本标签）
const SEMVER_TAG_PATTERN = /^v\d+\.\d+\.\d+/;

// 常规提交标题解析规则
const CONVENTIONAL_COMMIT_PATTERN = /^([a-z]+)(?:\([^)]+\))?!?\s*:\s*(.+)$/i;

// Full Changelog 对比链接行匹配规则
const FULL_CHANGELOG_LINE_PATTERN = /^\*\*Full Changelog\*\*:.*$/gm;

const HELP_TEXT = `用法:
  node scripts/extract-release-notes.mjs \\
    --tag <tag> \\
    [--changelog <path>] \\
    [--cwd <dir>] \\
    [--repo <owner/name>] \\
    [--prev-tag <tag>] \\
    [--release-notes-out <path>] \\
    [--updater-notes-out <path>]

说明:
  优先从 CHANGELOG.md 提取目标版本的发布说明；若未找到对应段落，
  则自动根据上一个 Tag 到当前 Tag 的 commit 标题兜底生成。
`;

/**
 * 规范化 Tag 与版本号（确保 tag 带前导 v，version 不带前导 v）。
 */
export function normalizeTagAndVersion(tagOrVersion) {
  if (typeof tagOrVersion !== 'string' || !tagOrVersion.trim()) {
    throw new Error('缺少必需的发布版本号 (--tag)');
  }
  const trimmed = tagOrVersion.trim();
  const version = trimmed.startsWith('v') ? trimmed.slice(1) : trimmed;
  if (!version) {
    throw new Error(`无效的发布版本号: "${tagOrVersion}"`);
  }
  return { tag: `v${version}`, version };
}

/**
 * 转义正则表达式中的特殊字符。
 */
function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * 从 CHANGELOG Markdown 文本中提取指定版本段落正文（不含版本标题行）。
 */
export function extractChangelogSection(changelogContent, version) {
  if (typeof changelogContent !== 'string' || !changelogContent.trim()) {
    return null;
  }
  const normalizedVersion = typeof version === 'string'
    ? version.trim().replace(/^v/, '')
    : '';
  if (!normalizedVersion) {
    return null;
  }

  const headingPattern = new RegExp(
    `^##\\s+\\[?v?${escapeRegExp(normalizedVersion)}\\]?(?:\\s*-\\s*.*|\\s*)$`,
  );
  const lines = changelogContent.split(/\r?\n/);
  const startIndex = lines.findIndex((line) => headingPattern.test(line));
  if (startIndex === -1) {
    return null;
  }

  const collected = [];
  for (let i = startIndex + 1; i < lines.length; i += 1) {
    if (/^##\s+/.test(lines[i])) {
      break;
    }
    collected.push(lines[i]);
  }

  const body = collected.join('\n').trim();
  return body || null;
}

/**
 * 根据 commit 标题列表兜底生成分组后的中文 Markdown 发布说明。
 */
export function buildFallbackNotesFromCommits(commitSubjects) {
  const buckets = new Map(CATEGORY_ORDER.map((category) => [category, []]));
  const otherCandidates = [];
  let hasUserFacingEntry = false;

  for (const rawSubject of Array.isArray(commitSubjects) ? commitSubjects : []) {
    if (typeof rawSubject !== 'string') {
      continue;
    }
    const subject = rawSubject.trim();
    if (!subject || /^Merge\s+/i.test(subject) || RELEASE_BUMP_PATTERN.test(subject)) {
      continue;
    }

    const match = subject.match(CONVENTIONAL_COMMIT_PATTERN);
    if (match) {
      const type = match[1].toLowerCase();
      const summary = match[2].trim();
      if (!summary) {
        continue;
      }
      const mappedCategory = COMMIT_CATEGORY_MAP[type];
      if (mappedCategory) {
        buckets.get(mappedCategory).push(summary);
        hasUserFacingEntry = true;
      } else {
        otherCandidates.push({ type, summary });
      }
      continue;
    }

    otherCandidates.push({ type: '', summary: subject });
  }

  if (!hasUserFacingEntry) {
    for (const item of otherCandidates) {
      buckets.get('其他变更').push(item.summary);
    }
  } else {
    for (const item of otherCandidates) {
      if (!IGNORED_COMMIT_TYPES.has(item.type)) {
        buckets.get('其他变更').push(item.summary);
      }
    }
  }

  const sections = [];
  for (const category of CATEGORY_ORDER) {
    const items = buckets.get(category);
    if (items.length === 0) {
      continue;
    }
    sections.push(`### ${category}\n${items.map((item) => `- ${item}`).join('\n')}`);
  }

  if (sections.length === 0) {
    return '常规维护与稳定性改进。';
  }
  return sections.join('\n\n');
}

/**
 * 将 Markdown 发布说明转换为适合应用内纯文本弹窗（whitespace-pre-wrap）展示的文本。
 */
export function formatUpdaterNotes(markdown) {
  if (typeof markdown !== 'string' || !markdown.trim()) {
    return '';
  }

  return markdown
    .replace(/\r\n/g, '\n')
    .replace(FULL_CHANGELOG_LINE_PATTERN, '')
    .split('\n')
    .map((line) => line.replace(/^#{1,6}\s+/, ''))
    .join('\n')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * 组合 GitHub Release 正文，并在信息齐全且未重复时追加 Full Changelog 对比链接。
 */
export function composeReleaseNotes({
  body,
  repo = '',
  previousTag = '',
  currentTag = '',
}) {
  const trimmedBody = typeof body === 'string' ? body.trim() : '';
  const hasCompareInfo = Boolean(
    repo && repo.trim() && previousTag && previousTag.trim() && currentTag && currentTag.trim(),
  );
  const alreadyHasCompare = /Full Changelog/i.test(trimmedBody);

  let result = trimmedBody;
  if (hasCompareInfo && !alreadyHasCompare) {
    const compareUrl = `https://github.com/${repo.trim()}/compare/${previousTag.trim()}...${currentTag.trim()}`;
    const footer = `**Full Changelog**: ${compareUrl}`;
    result = trimmedBody ? `${trimmedBody}\n\n${footer}` : footer;
  }

  return `${result}\n`;
}

/**
 * 在 Git 仓库中查找当前 Tag 之前最近的语义化版本 Tag。
 */
export function findPreviousTag(currentTag, cwd = process.cwd()) {
  try {
    const output = execFileSync(
      'git',
      ['tag', '--merged', currentTag, '--sort=-v:refname'],
      { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
    );
    const tags = output
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    return tags.find((tag) => tag !== currentTag && SEMVER_TAG_PATTERN.test(tag)) || '';
  } catch {
    return '';
  }
}

/**
 * 读取上一个 Tag 到当前 Tag 之间的非合并提交标题。
 */
export function readCommitSubjects({ previousTag = '', currentTag, cwd = process.cwd() }) {
  try {
    const range = previousTag ? `${previousTag}..${currentTag}` : currentTag;
    const output = execFileSync(
      'git',
      ['log', range, '--no-merges', '--pretty=format:%s'],
      { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
    );
    return output
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

/**
 * 解析目标版本的发布说明（优先读取 CHANGELOG.md，缺失时按 commit 自动兜底）。
 */
export function resolveReleaseNotes({
  tag: rawTag,
  changelogPath = 'CHANGELOG.md',
  cwd = process.cwd(),
  repo = '',
  previousTag: explicitPreviousTag = '',
}) {
  const { tag, version } = normalizeTagAndVersion(rawTag);
  const resolvedCwd = path.resolve(cwd);
  const resolvedChangelogPath = path.isAbsolute(changelogPath)
    ? changelogPath
    : path.resolve(resolvedCwd, changelogPath);

  const previousTag = explicitPreviousTag ? explicitPreviousTag.trim() : findPreviousTag(tag, resolvedCwd);

  let body = null;
  let source = 'changelog';
  if (fs.existsSync(resolvedChangelogPath)) {
    const content = fs.readFileSync(resolvedChangelogPath, 'utf8');
    body = extractChangelogSection(content, version);
  }

  if (!body) {
    source = 'commits';
    const subjects = readCommitSubjects({ previousTag, currentTag: tag, cwd: resolvedCwd });
    body = buildFallbackNotesFromCommits(subjects);
  }

  return {
    tag,
    version,
    previousTag,
    source,
    body,
    releaseNotes: composeReleaseNotes({ body, repo, previousTag, currentTag: tag }),
    updaterNotes: formatUpdaterNotes(body),
  };
}

/**
 * 解析 CLI 参数。
 */
function parseArgs(argv) {
  const options = {
    help: false,
    tag: '',
    changelog: 'CHANGELOG.md',
    cwd: process.cwd(),
    repo: '',
    prevTag: '',
    releaseNotesOut: '',
    updaterNotesOut: '',
  };

  const valueFlagMap = {
    '--tag': 'tag',
    '--version': 'tag',
    '--changelog': 'changelog',
    '--cwd': 'cwd',
    '--repo': 'repo',
    '--prev-tag': 'prevTag',
    '--release-notes-out': 'releaseNotesOut',
    '--updater-notes-out': 'updaterNotesOut',
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      options.help = true;
      return options;
    }
    const field = valueFlagMap[arg];
    if (!field) {
      throw new Error(`未知参数: ${arg}`);
    }
    const next = argv[i + 1];
    if (!next) {
      throw new Error(`参数 ${arg} 缺少值`);
    }
    options[field] = next;
    i += 1;
  }

  if (!options.tag) {
    throw new Error(`缺少必需参数: --tag\n\n${HELP_TEXT}`);
  }
  return options;
}

/**
 * 将文本写入目标路径（自动创建缺失的父目录）。
 */
function writeTextFile(filePath, content) {
  const resolved = path.resolve(filePath);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  fs.writeFileSync(resolved, content, 'utf8');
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

  const result = resolveReleaseNotes({
    tag: options.tag,
    changelogPath: options.changelog,
    cwd: options.cwd,
    repo: options.repo,
    previousTag: options.prevTag,
  });

  if (result.source === 'commits') {
    console.warn(
      `未在 ${options.changelog} 中找到版本 ${result.version} 的更新日志，已自动根据 commit 记录兜底生成发布说明。`,
    );
  }

  if (options.releaseNotesOut) {
    writeTextFile(options.releaseNotesOut, result.releaseNotes);
  }
  if (options.updaterNotesOut) {
    writeTextFile(options.updaterNotesOut, result.updaterNotes);
  }
  if (!options.releaseNotesOut && !options.updaterNotesOut) {
    process.stdout.write(result.releaseNotes);
  }
}

if (isDirectExecution()) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
