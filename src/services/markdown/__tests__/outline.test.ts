import { describe, expect, it } from 'vitest';
import {
  buildOutlineTreeNodes,
  extractMarkdownHeadings,
  getCollapseAllIndices,
  resolveVisibleActiveHeadingIndex,
} from '@/services/markdown/outline';

describe('extractMarkdownHeadings', () => {
  it('parses ATX H1–H6 headings, strips closing hashes, and normalizes CRLF/CR', () => {
    const md = [
      '# Title #',
      '## Section Two ###',
      '### Sub 3',
      '#### Sub 4',
      '##### Sub 5',
      '###### Sub 6',
      '##   ',
      '### ###',
    ].join('\r\n');

    expect(extractMarkdownHeadings(md)).toEqual([
      { id: 'heading-0-1', index: 0, level: 1, text: 'Title', line: 1 },
      { id: 'heading-1-2', index: 1, level: 2, text: 'Section Two', line: 2 },
      { id: 'heading-2-3', index: 2, level: 3, text: 'Sub 3', line: 3 },
      { id: 'heading-3-4', index: 3, level: 4, text: 'Sub 4', line: 4 },
      { id: 'heading-4-5', index: 4, level: 5, text: 'Sub 5', line: 5 },
      { id: 'heading-5-6', index: 5, level: 6, text: 'Sub 6', line: 6 },
    ]);
  });

  it('parses Setext headings while ignoring standalone horizontal rules', () => {
    const md = [
      'Main Heading',
      '===',
      '',
      'Sub Heading',
      '---',
      '',
      '---',
      '',
      '- list item',
      '---',
    ].join('\n');

    expect(extractMarkdownHeadings(md)).toEqual([
      { id: 'heading-0-1', index: 0, level: 1, text: 'Main Heading', line: 1 },
      { id: 'heading-1-4', index: 1, level: 2, text: 'Sub Heading', line: 4 },
    ]);
  });

  it('skips valid YAML and TOML frontmatter without swallowing unclosed dashes', () => {
    const yamlDoc = [
      '---',
      'title: Demo',
      '# comment in yaml',
      '---',
      '# Real Title',
    ].join('\n');
    expect(extractMarkdownHeadings(yamlDoc)).toEqual([
      { id: 'heading-0-5', index: 0, level: 1, text: 'Real Title', line: 5 },
    ]);

    const tomlDoc = [
      '+++',
      'title = "Demo"',
      '# comment in toml',
      '+++',
      '## Real Section',
    ].join('\n');
    expect(extractMarkdownHeadings(tomlDoc)).toEqual([
      { id: 'heading-0-5', index: 0, level: 2, text: 'Real Section', line: 5 },
    ]);

    const unclosed = ['---', '# Still Visible Heading'].join('\n');
    expect(extractMarkdownHeadings(unclosed)).toEqual([
      {
        id: 'heading-0-2',
        index: 0,
        level: 1,
        text: 'Still Visible Heading',
        line: 2,
      },
    ]);
  });

  it('ignores headings inside backtick and tilde fenced code blocks', () => {
    const md = [
      '# Before',
      '```bash',
      '# shell comment',
      '```',
      '~~~python',
      '## python comment',
      '~~~',
      '## After',
    ].join('\n');

    expect(extractMarkdownHeadings(md)).toEqual([
      { id: 'heading-0-1', index: 0, level: 1, text: 'Before', line: 1 },
      { id: 'heading-1-8', index: 1, level: 2, text: 'After', line: 8 },
    ]);
  });

  it('cleans inline formatting while preserving snake_case and generic types', () => {
    const md =
      '## **Bold** *Italic* ~~Old~~ `code_var` [Docs](https://example.com) ![Alt](a.png) snake_case_name Array<string>';

    expect(extractMarkdownHeadings(md)).toEqual([
      {
        id: 'heading-0-1',
        index: 0,
        level: 2,
        text: 'Bold Italic Old code_var Docs Alt snake_case_name Array<string>',
        line: 1,
      },
    ]);
  });

  it('keeps duplicate heading titles unambiguous with distinct index, id, and line', () => {
    const md = ['## 示例', 'text', '## 示例', 'more', '### 注意', '## 示例'].join(
      '\n',
    );

    expect(extractMarkdownHeadings(md)).toEqual([
      { id: 'heading-0-1', index: 0, level: 2, text: '示例', line: 1 },
      { id: 'heading-1-3', index: 1, level: 2, text: '示例', line: 3 },
      { id: 'heading-2-5', index: 2, level: 3, text: '注意', line: 5 },
      { id: 'heading-3-6', index: 3, level: 2, text: '示例', line: 6 },
    ]);
  });

  it('builds outline tree hierarchy, relative depths, and collapse-all indices', () => {
    const singleRootMd = [
      '# Doc Title',
      '## Intro',
      '## Redis',
      '### Basics',
      '#### TTL',
      '## MQ',
    ].join('\n');
    const nodes = buildOutlineTreeNodes(extractMarkdownHeadings(singleRootMd));

    expect(
      nodes.map(({ heading, parentIndex, hasChildren, depth }) => ({
        text: heading.text,
        parentIndex,
        hasChildren,
        depth,
      })),
    ).toEqual([
      { text: 'Doc Title', parentIndex: null, hasChildren: true, depth: 0 },
      { text: 'Intro', parentIndex: 0, hasChildren: false, depth: 1 },
      { text: 'Redis', parentIndex: 0, hasChildren: true, depth: 1 },
      { text: 'Basics', parentIndex: 2, hasChildren: true, depth: 2 },
      { text: 'TTL', parentIndex: 3, hasChildren: false, depth: 3 },
      { text: 'MQ', parentIndex: 0, hasChildren: false, depth: 1 },
    ]);

    // 单个顶级 H1 且存在更深父节点时，保留根展开，仅收起下级父章节
    expect(getCollapseAllIndices(nodes)).toEqual([2, 3]);

    // 多个顶级标题时，收起所有含子标题的父节点
    const multiRootNodes = buildOutlineTreeNodes(
      extractMarkdownHeadings('## A\n### A1\n## B\n### B1'),
    );
    expect(getCollapseAllIndices(multiRootNodes)).toEqual([0, 2]);

    // 扁平无嵌套标题时返回空集合
    const flatNodes = buildOutlineTreeNodes(
      extractMarkdownHeadings('## One\n## Two'),
    );
    expect(getCollapseAllIndices(flatNodes)).toEqual([]);
  });

  it('resolves visible active heading to outermost collapsed ancestor', () => {
    const nodes = buildOutlineTreeNodes(
      extractMarkdownHeadings(
        '# Doc\n## Redis\n### Basics\n#### TTL\n## MQ',
      ),
    );

    expect(resolveVisibleActiveHeadingIndex(null, nodes, new Set())).toBeNull();
    expect(resolveVisibleActiveHeadingIndex(3, nodes, new Set())).toBe(3);
    // 仅收起 Basics（index 2）时，TTL（index 3）高亮回退到 Basics
    expect(resolveVisibleActiveHeadingIndex(3, nodes, new Set([2]))).toBe(2);
    // 同时收起 Redis（index 1）与 Basics（index 2）时，回退到最外层可见祖先 Redis
    expect(resolveVisibleActiveHeadingIndex(3, nodes, new Set([1, 2]))).toBe(1);
    // 同级未收起章节保持自身高亮
    expect(resolveVisibleActiveHeadingIndex(4, nodes, new Set([1, 2]))).toBe(4);
  });
});
