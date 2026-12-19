import postcssCascadeLayers from '@csstools/postcss-cascade-layers';
import postcss from 'postcss';

/** 允许前置抽离的纯自定义属性级联层白名单 */
const EXTRACTABLE_VAR_LAYERS = new Set(['properties', 'theme']);

/**
 * 判断单个 `@layer` 块内的全部声明是否均为 CSS 自定义属性（`--*`）。
 * 只要存在任意普通样式属性，就禁止抽离以避免破坏层叠权重。
 */
function isPureCustomPropertyLayerBlock(atRule) {
  let pure = true;
  atRule.walkDecls((decl) => {
    if (!decl.prop.startsWith('--')) {
      pure = false;
      return false;
    }
    return undefined;
  });
  return pure;
}

/**
 * 展开 CSS `@layer`（兼容 macOS 11 / iOS 14 WebKit）：
 * - 不含 `@layer` 的预展平第三方样式原样透传，避免二次加权膨胀；
 * - 若白名单层（`properties` / `theme`）同名块全部仅含 `--*` 自定义属性，
 *   则在展平前按声明顺序抽离并在展平后插回顶部，使 `base` 保持 0 层 `:not(#\#)`。
 */
export async function flattenCssLayers(code, from) {
  if (!code.includes('@layer')) {
    return code;
  }

  const root = postcss.parse(code, { from });
  const declaredOrder = [];
  const layerBlocksByName = new Map();

  root.walkAtRules('layer', (atRule) => {
    if (!atRule.nodes || atRule.nodes.length === 0) {
      for (const rawName of atRule.params.split(',')) {
        const name = rawName.trim();
        if (name && !declaredOrder.includes(name)) {
          declaredOrder.push(name);
        }
      }
      return;
    }

    const name = atRule.params.trim();
    if (!EXTRACTABLE_VAR_LAYERS.has(name)) {
      return;
    }

    const list = layerBlocksByName.get(name) ?? [];
    list.push(atRule);
    layerBlocksByName.set(name, list);
  });

  // 按层名整体判定：仅当该层名的所有块都满足纯变量条件时才整体抽离
  const extractedByLayer = new Map();
  for (const [name, blocks] of layerBlocksByName) {
    if (!blocks.every(isPureCustomPropertyLayerBlock)) {
      continue;
    }
    const nodes = [];
    for (const block of blocks) {
      if (block.nodes) {
        nodes.push(...block.nodes.map((node) => node.clone()));
      }
      block.remove();
    }
    extractedByLayer.set(name, nodes);
  }

  if (extractedByLayer.size > 0) {
    root.walkAtRules('layer', (atRule) => {
      if (atRule.nodes && atRule.nodes.length > 0) {
        return;
      }
      const kept = atRule.params
        .split(',')
        .map((s) => s.trim())
        .filter((name) => name && !extractedByLayer.has(name));
      if (kept.length === 0) {
        atRule.remove();
      } else {
        atRule.params = kept.join(', ');
      }
    });
  }

  const remainingCss = root.toString();
  const flattenedRoot = remainingCss.includes('@layer')
    ? postcss.parse(
        (await postcss([postcssCascadeLayers()]).process(remainingCss, { from }))
          .css,
        { from },
      )
    : root;

  if (extractedByLayer.size > 0) {
    // 严格按声明顺序（如先 properties 后 theme）前置，避免被源码出现顺序反转
    const orderedNames = [
      ...declaredOrder.filter((name) => extractedByLayer.has(name)),
      ...Array.from(extractedByLayer.keys()).filter(
        (name) => !declaredOrder.includes(name),
      ),
    ];
    const orderedNodes = [];
    for (const name of orderedNames) {
      orderedNodes.push(...extractedByLayer.get(name));
    }
    for (let i = orderedNodes.length - 1; i >= 0; i -= 1) {
      flattenedRoot.prepend(orderedNodes[i]);
    }
  }

  return flattenedRoot.toString();
}
