/** 展开 CSS `@layer`（兼容旧版 WebKit），并将纯自定义属性层前置保持 `base` 零加权 */
export function flattenCssLayers(code: string, from?: string): Promise<string>;
