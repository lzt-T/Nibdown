import { convertFileSrc } from '@tauri-apps/api/core';

/** 自定义本地图片协议名 */
export const NIBDOWN_FILE_SCHEME = 'nibdown-file';

/** 生成自定义协议预览 URL 的函数类型 */
export type PreviewUriBuilder = (absolutePath: string) => string;

const SKIPPED_PROTOCOLS = [
  'http://',
  'https://',
  'data:',
  'blob:',
  'mailto:',
  'asset:',
  'nibdown-file:',
];

/** 默认使用 Tauri `convertFileSrc` 生成跨平台受控图片 URL */
export function buildDefaultPreviewUri(absolutePath: string): string {
  return convertFileSrc(absolutePath, NIBDOWN_FILE_SCHEME);
}

/** 规范化为 POSIX 分隔符，保留盘符或根斜杠 */
function toPosix(input: string): string {
  return input.replace(/\\/g, '/');
}

function isWindowsAbsolute(posixPath: string): boolean {
  return /^[A-Za-z]:\//.test(posixPath);
}

function isAbsoluteFsPath(posixPath: string): boolean {
  return posixPath.startsWith('/') || isWindowsAbsolute(posixPath);
}

function stripTrailingSlash(posixPath: string): string {
  if (posixPath === '/' || /^[A-Za-z]:\/$/.test(posixPath)) {
    return posixPath;
  }
  return posixPath.replace(/\/+$/, '');
}

/** 规范化路径中的 `.` 与 `..` 片段 */
function normalizePosixPath(posixPath: string): string {
  const winDriveMatch = posixPath.match(/^([A-Za-z]:)(\/.*)?$/);
  const prefix = winDriveMatch ? winDriveMatch[1] : posixPath.startsWith('/') ? '' : null;
  const body = winDriveMatch ? winDriveMatch[2] || '/' : posixPath;
  const parts = body.split('/');
  const stack: string[] = [];

  for (const seg of parts) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      if (stack.length > 0 && stack[stack.length - 1] !== '..') {
        stack.pop();
      } else if (prefix === null) {
        stack.push('..');
      }
      continue;
    }
    stack.push(seg);
  }

  if (prefix !== null) {
    return `${prefix}/${stack.join('/')}`;
  }
  return stack.join('/');
}

/** 基于文档目录解析本地相对图片路径为绝对路径 */
export function resolveRelativeAssetPath(
  docDir: string,
  relativeDest: string,
): string | null {
  const cleanDir = stripTrailingSlash(toPosix(docDir.trim()));
  if (!cleanDir) return null;

  let decoded = relativeDest.trim();
  if (decoded.startsWith('<') && decoded.endsWith('>')) {
    decoded = decoded.slice(1, -1).trim();
  }
  try {
    decoded = decodeURI(decoded);
  } catch {
    // 保留原始非标准百分号编码文本
  }

  const posixRel = toPosix(decoded);
  if (isAbsoluteFsPath(posixRel)) {
    return normalizePosixPath(posixRel);
  }
  return normalizePosixPath(`${cleanDir}/${posixRel}`);
}

/** 从 `nibdown-file://` 或 `http(s)://nibdown-file.localhost/` URL 提取本地绝对路径 */
export function extractLocalPathFromProtocolUrl(url: string): string | null {
  const trimmed = url.trim();
  const patterns = [
    /^nibdown-file:\/\/localhost(\/.*)$/i,
    /^nibdown-file:\/\/(\/.*)$/i,
    /^https?:\/\/nibdown-file\.localhost(\/.*)$/i,
  ];
  for (const pattern of patterns) {
    const match = trimmed.match(pattern);
    if (!match) continue;
    const rawPath = match[1].split(/[?#]/)[0];
    let decoded = rawPath;
    try {
      decoded = decodeURIComponent(rawPath);
    } catch {
      // 解码失败则回退原始字符串
    }
    if (/^\/[A-Za-z]:\//.test(decoded)) {
      return normalizePosixPath(decoded.slice(1));
    }
    return normalizePosixPath(decoded);
  }
  return null;
}

/** 计算绝对文件相对 `docDir` 的便携 POSIX 路径；超出同盘符则原样返回 */
function toRelativeFromDocDir(absFile: string, docDir: string): string | null {
  const normFile = normalizePosixPath(toPosix(absFile));
  const normDir = stripTrailingSlash(normalizePosixPath(toPosix(docDir)));

  const fileParts = normFile.split('/');
  const dirParts = normDir.split('/');
  if (fileParts.length === 0 || dirParts.length === 0) return null;

  // Windows 下盘符大小写不敏感比较
  const compareSeg = (a: string, b: string) =>
    isWindowsAbsolute(normFile)
      ? a.toLowerCase() === b.toLowerCase()
      : a === b;

  if (!compareSeg(fileParts[0], dirParts[0])) {
    return null;
  }

  let common = 0;
  const maxLen = Math.min(fileParts.length, dirParts.length);
  while (common < maxLen && compareSeg(fileParts[common], dirParts[common])) {
    common += 1;
  }

  const upCount = dirParts.length - common;
  const downParts = fileParts.slice(common);
  if (upCount === 0) {
    return `./${downParts.join('/')}`;
  }
  return `${'../'.repeat(upCount)}${downParts.join('/')}`;
}

/** 对非代码块、非行内代码片段应用转换函数 */
function mapOutsideCode(
  markdown: string,
  transformer: (segment: string) => string,
): string {
  // 优先匹配围栏代码块与行内反引号片段，原样保留不作路径改写
  const codePattern =
    /(?:^|\n)[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?\n[ \t]*\1[ \t]*(?=\n|$)|(`+)[^`\n]+\2/g;
  let result = '';
  let lastIndex = 0;

  for (const match of markdown.matchAll(codePattern)) {
    const start = match.index ?? 0;
    if (start > lastIndex) {
      result += transformer(markdown.slice(lastIndex, start));
    }
    result += match[0];
    lastIndex = start + match[0].length;
  }

  if (lastIndex < markdown.length) {
    result += transformer(markdown.slice(lastIndex));
  }
  return result;
}

function shouldSkipDestination(dest: string): boolean {
  const clean = dest.trim().replace(/^<|>$/g, '').toLowerCase();
  if (!clean || clean.startsWith('#')) return true;
  if (clean.startsWith('http://nibdown-file.localhost') || clean.startsWith('https://nibdown-file.localhost')) {
    return true;
  }
  return SKIPPED_PROTOCOLS.some((protocol) => clean.startsWith(protocol));
}

function replaceImageDestinations(
  segment: string,
  mapDest: (dest: string) => string,
): string {
  // 处理标准 Markdown 图片语法 ![alt](dest "title")
  const mdReplaced = segment.replace(
    /!\[([^\]]*)\]\((<[^>]+>|[^)\s]+)(\s+(?:"[^"]*"|'[^']*'))?\)/g,
    (full, alt: string, rawDest: string, title = '') => {
      const nextDest = mapDest(rawDest);
      if (nextDest === rawDest) return full;
      return `![${alt}](${nextDest}${title})`;
    },
  );

  // 处理 HTML <img src="..."> 标签
  return mdReplaced.replace(
    /(<img\b[^>]*?\bsrc=)(["'])([^"']+)\2/gi,
    (full, prefix: string, quote: string, rawDest: string) => {
      const nextDest = mapDest(rawDest);
      if (nextDest === rawDest) return full;
      return `${prefix}${quote}${nextDest}${quote}`;
    },
  );
}

/** 打开文档时，将磁盘上的相对本地图片路径转换为 `nibdown-file` 预览 URI */
export function toPreviewMarkdown(
  markdown: string,
  docDir: string,
  buildUri: PreviewUriBuilder = buildDefaultPreviewUri,
): string {
  if (!docDir.trim()) return markdown;
  return mapOutsideCode(markdown, (segment) =>
    replaceImageDestinations(segment, (rawDest) => {
      if (shouldSkipDestination(rawDest)) return rawDest;
      const absPath = resolveRelativeAssetPath(docDir, rawDest);
      if (!absPath) return rawDest;
      return buildUri(absPath);
    }),
  );
}

/** 保存文档或切入源码模式时，将 `nibdown-file` 预览 URI 还原为便携相对路径 */
export function toPortableMarkdown(markdown: string, docDir: string): string {
  if (!docDir.trim()) return markdown;
  return mapOutsideCode(markdown, (segment) =>
    replaceImageDestinations(segment, (rawDest) => {
      const clean = rawDest.trim().replace(/^<|>$/g, '');
      const absPath = extractLocalPathFromProtocolUrl(clean);
      if (!absPath) return rawDest;
      const rel = toRelativeFromDocDir(absPath, docDir);
      if (!rel) return rawDest;
      return /\s/.test(rel) ? `<${rel}>` : rel;
    }),
  );
}
