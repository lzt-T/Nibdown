import type { EditorScrollSnapshot } from '@/types/document';

/** Markdown 标题层级（H1–H6） */
export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

/** 解析后的文档标题大纲项 */
export interface OutlineHeading {
  /** 用于列表键与区分同名标题的唯一标识 */
  id: string;
  /** 标题在文档中的出现序号（0-based，用于 WYSIWYG DOM 节点匹配） */
  index: number;
  /** 标题级别（1–6） */
  level: HeadingLevel;
  /** 清洗行内 Markdown 语法后的展示文本 */
  text: string;
  /** 标题所在源码行号（1-based，用于源码编辑器定位） */
  line: number;
}

/** 编辑器暴露给外层页面的大纲跳转与滚动位置句柄 */
export interface EditorNavigationHandle {
  /** 滚动并定位到指定标题 */
  scrollToHeading: (heading: OutlineHeading) => void;
  /** 读取当前编辑区滚动容器的纵向滚动位置 */
  getScrollTop: () => number;
  /** 读取当前编辑区滚动锚点快照（块索引/行号 + 偏移量） */
  getScrollSnapshot: () => EditorScrollSnapshot;
  /** 设置当前编辑区滚动容器的纵向滚动位置 */
  setScrollTop: (top: number) => void;
}

/** 带有父子层级与缩进深度的扁平大纲树节点 */
export interface OutlineTreeNode {
  /** 原始标题项 */
  heading: OutlineHeading;
  /** 最近的上级标题出现序号（顶级节点为 null） */
  parentIndex: number | null;
  /** 是否存在下级子标题 */
  hasChildren: boolean;
  /** 相对文档最浅标题层级的缩进深度（从 0 开始） */
  depth: number;
}

const ATX_HEADING_RE = /^ {0,3}(#{1,6})(?:[ \t]+(.*)|[ \t]*)$/;
const ATX_CLOSING_HASH_RE = /[ \t]+#+[ \t]*$/;
const SETEXT_UNDERLINE_RE = /^ {0,3}(=+|-+)[ \t]*$/;
const FENCE_OPEN_RE = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const NON_SETEXT_CANDIDATE_RE =
  /^(?: {4,}|\t| {0,3}>| {0,3}(?:[-*+]|\d+[.)])(?:[ \t]|$))/;

/** 查找首部 Frontmatter 的结束行下标（无合法闭合行时返回 -1） */
function findFrontmatterEndLine(lines: string[]): number {
  if (lines.length < 2) return -1;
  const first = lines[0].trimEnd();
  if (first !== '---' && first !== '+++') return -1;

  for (let i = 1; i < lines.length; i += 1) {
    const trimmed = lines[i].trimEnd();
    if (first === '---' && (trimmed === '---' || trimmed === '...')) {
      return i;
    }
    if (first === '+++' && trimmed === '+++') {
      return i;
    }
  }
  return -1;
}

/** 清洗标题文本中的行内 Markdown 语法，保留可见文字、下划线标识符与泛型尖括号 */
function cleanHeadingText(raw: string): string {
  let text = raw
    // 图片 ![alt](url) 保留替代文本
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    // 行内链接 [label](url) 保留链接文字
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    // 引用式链接 [label][ref] 保留链接文字
    .replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1')
    // 行内代码保留内容
    .replace(/`+([^`]+)`+/g, '$1')
    // 粗斜体、粗体、删除线、斜体
    .replace(/\*\*\*([^*]+)\*\*\*/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    // 下划线强调仅匹配单词边界外侧，避免破坏 snake_case_name 标识符
    .replace(/(^|[^\w])__([^_]+)__(?=[^\w]|$)/g, '$1$2')
    .replace(/(^|[^\w])_([^_]+)_(?=[^\w]|$)/g, '$1$2')
    // 去除 Markdown 常见反斜杠转义符
    .replace(/\\([\\`*_{}[\]()#+\-.!~|<>])/g, '$1')
    .replace(/[ \t]+/g, ' ')
    .trim();

  return text;
}

/** 判断某行是否为可关闭当前围栏代码块的结束行 */
function isFenceCloseLine(
  line: string,
  fenceChar: string,
  fenceLength: number,
): boolean {
  const escapedChar = fenceChar === '`' ? '`' : '~';
  const closeRe = new RegExp(`^ {0,3}${escapedChar}{${fenceLength},}[ \t]*$`);
  return closeRe.test(line);
}

/** 单遍扫描 Markdown 文本并提取 H1–H6 标题列表（跳过 Frontmatter 与围栏代码块） */
export function extractMarkdownHeadings(markdown: string): OutlineHeading[] {
  if (!markdown) return [];
  const normalized = markdown.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  const headings: OutlineHeading[] = [];

  const frontmatterEnd = findFrontmatterEndLine(lines);
  let i = frontmatterEnd >= 0 ? frontmatterEnd + 1 : 0;

  let activeFenceChar: string | null = null;
  let activeFenceLength = 0;

  const pushHeading = (level: HeadingLevel, rawText: string, lineNumber: number) => {
    const text = cleanHeadingText(rawText);
    if (!text) return;
    const index = headings.length;
    headings.push({
      id: `heading-${index}-${lineNumber}`,
      index,
      level,
      text,
      line: lineNumber,
    });
  };

  for (; i < lines.length; i += 1) {
    const line = lines[i];

    if (activeFenceChar !== null) {
      if (isFenceCloseLine(line, activeFenceChar, activeFenceLength)) {
        activeFenceChar = null;
        activeFenceLength = 0;
      }
      continue;
    }

    const fenceMatch = FENCE_OPEN_RE.exec(line);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      const info = fenceMatch[2];
      // CommonMark 约定：反引号围栏的 info string 不能包含反引号
      if (marker[0] !== '`' || !info.includes('`')) {
        activeFenceChar = marker[0];
        activeFenceLength = marker.length;
        continue;
      }
    }

    const atxMatch = ATX_HEADING_RE.exec(line);
    if (atxMatch) {
      const level = atxMatch[1].length as HeadingLevel;
      const body = (atxMatch[2] ?? '').replace(ATX_CLOSING_HASH_RE, '').trim();
      // 整行仅由闭合 # 组成时视为无内容空标题
      const sanitized = /^#+$/.test(body) ? '' : body;
      pushHeading(level, sanitized, i + 1);
      continue;
    }

    // 尝试匹配 Setext 标题（下一行为 === 或 ---）
    if (
      i + 1 < lines.length &&
      line.trim().length > 0 &&
      !NON_SETEXT_CANDIDATE_RE.test(line)
    ) {
      const underlineMatch = SETEXT_UNDERLINE_RE.exec(lines[i + 1]);
      if (underlineMatch) {
        const level: HeadingLevel = underlineMatch[1][0] === '=' ? 1 : 2;
        pushHeading(level, line.trim(), i + 1);
        i += 1;
      }
    }
  }

  return headings;
}

/** 通过单调栈构建大纲父子关系、可折叠标记与相对缩进深度 */
export function buildOutlineTreeNodes(
  headings: OutlineHeading[],
): OutlineTreeNode[] {
  if (headings.length === 0) return [];
  const minLevel = headings.reduce(
    (min, heading) => Math.min(min, heading.level),
    6,
  );
  const stack: OutlineHeading[] = [];
  const nodes: OutlineTreeNode[] = [];

  for (const heading of headings) {
    while (
      stack.length > 0 &&
      stack[stack.length - 1].level >= heading.level
    ) {
      stack.pop();
    }
    const parent = stack.length > 0 ? stack[stack.length - 1] : null;
    if (parent !== null) {
      nodes[parent.index].hasChildren = true;
    }
    nodes.push({
      heading,
      parentIndex: parent ? parent.index : null,
      hasChildren: false,
      depth: heading.level - minLevel,
    });
    stack.push(heading);
  }

  return nodes;
}

/** 计算“全部收起”时应折叠的父标题索引（单顶级根标题且有下级父节点时保留根展开） */
export function getCollapseAllIndices(nodes: OutlineTreeNode[]): number[] {
  const collapsible = nodes.filter((node) => node.hasChildren);
  if (collapsible.length === 0) return [];

  const rootNodes = nodes.filter((node) => node.parentIndex === null);
  if (rootNodes.length === 1) {
    const nestedCollapsible = collapsible.filter(
      (node) => node.parentIndex !== null,
    );
    if (nestedCollapsible.length > 0) {
      return nestedCollapsible.map((node) => node.heading.index);
    }
  }

  return collapsible.map((node) => node.heading.index);
}

/** 计算折叠态下 Scroll-Spy 应高亮的可见标题索引（命中隐藏子节点时回退到最外层已折叠祖先） */
export function resolveVisibleActiveHeadingIndex(
  activeIndex: number | null,
  nodes: OutlineTreeNode[],
  collapsedIndices: ReadonlySet<number>,
): number | null {
  if (activeIndex === null || activeIndex < 0 || activeIndex >= nodes.length) {
    return null;
  }

  let visibleIndex = activeIndex;
  let cursor = nodes[activeIndex].parentIndex;
  while (cursor !== null) {
    if (collapsedIndices.has(cursor)) {
      visibleIndex = cursor;
    }
    cursor = nodes[cursor].parentIndex;
  }
  return visibleIndex;
}
