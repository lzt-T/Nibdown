import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { flattenCssLayers } from './flatten-css-layers.mjs';

const ROOT_DIR = process.cwd();

/** 按大括号层级提取首个匹配的 @media 块完整源码 */
function extractMediaBlock(css, queryHeader) {
  const start = css.indexOf(queryHeader);
  if (start === -1) return null;
  const openBrace = css.indexOf('{', start);
  if (openBrace === -1) return null;
  let depth = 1;
  for (let i = openBrace + 1; i < css.length; i += 1) {
    if (css[i] === '{') depth += 1;
    else if (css[i] === '}') depth -= 1;
    if (depth === 0) {
      return css.slice(start, i + 1);
    }
  }
  return null;
}

describe('sheet CSS animation & editor override isolation', () => {
  it('defines filter-free nb-sheet-* keyframes and keeps editor-overrides unlayered', () => {
    const themeCss = readFileSync(
      resolve(ROOT_DIR, 'src/styles/theme.css'),
      'utf8',
    );
    const overridesCss = readFileSync(
      resolve(ROOT_DIR, 'src/styles/editor-overrides.css'),
      'utf8',
    );

    const sheetKeyframes = themeCss.match(
      /@keyframes\s+nb-sheet-[^{]+\{(?:[^{}]|\{[^}]*\})*\}/g,
    );
    expect(sheetKeyframes?.length).toBe(10);
    for (const block of sheetKeyframes ?? []) {
      expect(block).not.toContain('filter:');
      expect(block).not.toMatch(/\b(enter|exit)\b/);
    }

    expect(themeCss).not.toContain('.nb-editor-canvas .zt-md');
    expect(overridesCss).not.toContain('@layer');
    expect(overridesCss).toContain('.nb-editor-canvas .zt-md');
  });

  it('scopes custom scrollbar styles to fine-pointer hover devices and flattens cleanly', async () => {
    const themeCss = readFileSync(
      resolve(ROOT_DIR, 'src/styles/theme.css'),
      'utf8',
    );
    const mediaHeader = '@media (hover: hover) and (pointer: fine)';
    const mediaBlock = extractMediaBlock(themeCss, mediaHeader);

    expect(mediaBlock).not.toBeNull();
    expect(mediaBlock).toContain('scrollbar-width: thin');
    expect(mediaBlock).toContain('scrollbar-color:');
    expect(mediaBlock).toContain('*::-webkit-scrollbar');
    expect(mediaBlock).toContain('*::-webkit-scrollbar-track');
    expect(mediaBlock).toContain('*::-webkit-scrollbar-thumb');
    expect(mediaBlock).toContain('*::-webkit-scrollbar-thumb:hover');

    const outsideMedia = themeCss.replace(mediaBlock, '');
    expect(outsideMedia).not.toContain('scrollbar-width: thin');
    expect(outsideMedia).not.toContain('scrollbar-color:');
    expect(outsideMedia).not.toContain('*::-webkit-scrollbar');

    const flattened = await flattenCssLayers(themeCss, 'src/styles/theme.css');
    expect(flattened).not.toContain('@layer');
    expect(flattened).toContain(mediaHeader);
    expect(flattened).not.toMatch(/::-webkit-scrollbar[^{]*:not\(#\\#\)/);
  });
});
