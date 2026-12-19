import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import postcss from 'postcss';
import { compile as compileTailwind } from 'tailwindcss';
import { describe, expect, it } from 'vitest';
import { flattenCssLayers } from './flatten-css-layers.mjs';

const require = createRequire(import.meta.url);
const ROOT_DIR = process.cwd();
const THEME_CSS_PATH = resolve(ROOT_DIR, 'src/styles/theme.css');

/** 统计单条选择器中 `:not(#\#)` 垫片的数量 */
function countNotHack(selector) {
  return (selector.match(/:not\(#\\#\)/g) ?? []).length;
}

/** 解析 Tailwind `@import` 目标样式表 */
async function loadStylesheet(id, base) {
  const resolved =
    id === 'tailwindcss'
      ? require.resolve('tailwindcss/index.css')
      : id === 'tw-animate-css'
        ? require.resolve('tw-animate-css')
        : resolve(base, id);
  return {
    path: resolved,
    base: dirname(resolved),
    content: readFileSync(resolved, 'utf8'),
  };
}

describe('flattenCssLayers', () => {
  it('flattens real theme.css with base resets at 0 specificity and preserves layer order', async () => {
    const themeCss = readFileSync(THEME_CSS_PATH, 'utf8');
    const compiler = await compileTailwind(themeCss, {
      base: dirname(THEME_CSS_PATH),
      loadStylesheet,
    });
    const compiled = compiler.build([
      'flex',
      'px-8',
      'pt-6',
      'py-2.5',
      'border',
      'border-dashed',
      'bg-sheet',
      'text-foreground',
    ]);
    const flattened = await flattenCssLayers(compiled, THEME_CSS_PATH);

    expect(flattened).not.toContain('@layer');

    const root = postcss.parse(flattened);
    let maxDepth = 0;
    const depths = {};
    const positions = {};

    root.walkRules((rule) => {
      const body = rule.toString();
      for (const rawSelector of rule.selector.split(',')) {
        const selector = rawSelector.trim();
        const depth = countNotHack(selector);
        if (depth > maxDepth) {
          maxDepth = depth;
        }
        if (depths.properties === undefined && body.includes('--tw-border-style: solid')) {
          depths.properties = depth;
          positions.properties = rule.source?.start?.offset ?? flattened.indexOf(body);
        }
        if (
          depths.theme === undefined &&
          selector === ':root' &&
          body.includes('--spacing')
        ) {
          depths.theme = depth;
          positions.theme = rule.source?.start?.offset ?? flattened.indexOf(body);
        }
        if (
          depths.baseStar === undefined &&
          selector === '*' &&
          body.includes('box-sizing')
        ) {
          depths.baseStar = depth;
        }
        if (depths.baseH1 === undefined && selector === 'h1') {
          depths.baseH1 = depth;
        }
        if (depths.baseTable === undefined && selector === 'table') {
          depths.baseTable = depth;
        }
        if (
          depths.baseRoot === undefined &&
          selector === ':where(#root)'
        ) {
          depths.baseRoot = depth;
        }
        if (
          depths.components === undefined &&
          selector.startsWith('.nb-sheet-overlay')
        ) {
          depths.components = depth;
        }
        if (depths.px8 === undefined && selector.startsWith('.px-8')) {
          depths.px8 = depth;
          positions.utilities = rule.source?.start?.offset ?? flattened.indexOf(body);
        }
        if (
          depths.borderDashed === undefined &&
          selector.startsWith('.border-dashed')
        ) {
          depths.borderDashed = depth;
        }
        if (
          depths.unlayeredTabStrip === undefined &&
          selector.startsWith('.nb-tab-strip')
        ) {
          depths.unlayeredTabStrip = depth;
        }
        if (
          depths.unlayeredRoot === undefined &&
          selector.startsWith(':root') &&
          body.includes('--nb-bg-tray')
        ) {
          depths.unlayeredRoot = depth;
        }
      }
    });

    expect(depths.properties).toBe(0);
    expect(depths.theme).toBe(0);
    expect(depths.baseStar).toBe(0);
    expect(depths.baseH1).toBe(0);
    expect(depths.baseTable).toBe(0);
    expect(depths.baseRoot).toBe(0);
    expect(depths.components).toBe(1);
    expect(depths.px8).toBe(2);
    expect(depths.borderDashed).toBe(2);
    expect(depths.unlayeredTabStrip).toBe(3);
    expect(depths.unlayeredRoot).toBe(3);
    expect(maxDepth).toBeLessThanOrEqual(3);

    expect(positions.properties).toBeLessThan(positions.theme);
    expect(positions.theme).toBeLessThan(positions.utilities);
  });

  it('passes through pre-flattened stylesheets without @layer untouched', async () => {
    const preFlattened =
      '.zt-md-editor:not(#\\#):not(#\\#):not(#\\#) .ProseMirror h1 { font-size: 1.85em; }';
    const result = await flattenCssLayers(preFlattened, 'style.css');
    expect(result).toBe(preFlattened);
  });

  it('falls back to cascade-layers flattening when any block of a variable layer has non-variable declarations', async () => {
    const mixedCss = `
      @layer properties;
      @layer theme, base, utilities;
      @layer theme { :root { --a: 1; } }
      @layer theme { .foo { color: red; } }
      @layer base { h1 { font-size: inherit; } }
      @layer utilities { .foo { color: blue; } }
    `;
    const flattened = await flattenCssLayers(mixedCss, 'mixed.css');
    expect(flattened).not.toContain('@layer');

    const root = postcss.parse(flattened);
    let themeVarDepth;
    let themeRuleDepth;
    let utilityRuleDepth;

    root.walkRules((rule) => {
      const depth = countNotHack(rule.selector);
      if (rule.selector.startsWith(':root') && rule.toString().includes('--a')) {
        themeVarDepth = depth;
      }
      if (rule.selector.startsWith('.foo') && rule.toString().includes('red')) {
        themeRuleDepth = depth;
      }
      if (rule.selector.startsWith('.foo') && rule.toString().includes('blue')) {
        utilityRuleDepth = depth;
      }
    });

    // 安全守卫触发：整个 theme 层均未抽离，按原生级联保留在 utilities 之下
    expect(themeVarDepth).toBeGreaterThan(0);
    expect(themeRuleDepth).toBeGreaterThan(0);
    expect(utilityRuleDepth).toBeGreaterThan(themeRuleDepth);
  });
});
