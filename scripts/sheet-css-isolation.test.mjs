import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT_DIR = process.cwd();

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
});
