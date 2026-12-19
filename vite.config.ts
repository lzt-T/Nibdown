import { resolve } from 'node:path';
import postcssCascadeLayers from '@csstools/postcss-cascade-layers';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import postcss from 'postcss';
import { defineConfig, type Plugin } from 'vite';

/** 构建期按模块单次展开 CSS `@layer`（跳过无 `@layer` 的第三方样式），兼容 macOS 11 / iOS 14 WebKit */
function flattenCssLayersPlugin(): Plugin {
  const processor = postcss([postcssCascadeLayers()]);
  return {
    name: 'flatten-css-layers',
    apply: 'build',
    enforce: 'pre',
    async transform(code, id) {
      const cleanId = id.split('?', 1)[0];
      if (!cleanId.endsWith('.css') || !code.includes('@layer')) {
        return null;
      }
      const result = await processor.process(code, { from: id });
      return { code: result.css, map: null };
    },
    async generateBundle(_options, bundle) {
      // 兜底检查最终产物：正常情况下含 @layer 的源码样式已在 transform 阶段单次展平
      for (const output of Object.values(bundle)) {
        if (output.type !== 'asset' || !output.fileName.endsWith('.css')) {
          continue;
        }
        const rawSource =
          typeof output.source === 'string'
            ? output.source
            : new TextDecoder().decode(output.source);
        if (!rawSource.includes('@layer')) continue;
        this.warn(
          `[flatten-css-layers] ${output.fileName} 仍包含残留 @layer，执行兜底展平`,
        );
        const result = await processor.process(rawSource, { from: undefined });
        output.source = result.css;
      }
    },
  };
}

/** Vite 构建与 Tauri 开发服务器配置 */
export default defineConfig(() => ({
  plugins: [react(), tailwindcss(), flattenCssLayersPlugin()],
  clearScreen: false,
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  server: {
    port: 1420,
    strictPort: true,
    host: process.env.TAURI_DEV_HOST || false,
    hmr: process.env.TAURI_DEV_HOST
      ? {
          protocol: 'ws',
          host: process.env.TAURI_DEV_HOST,
          port: 1421,
        }
      : undefined,
    watch: {
      ignored: ['**/src-tauri/**'],
    },
  },
  build: {
    rollupOptions: {
      output: {
        /** 拆分 React、UI 原语与编辑器核心包，避免首屏外壳被大块同步代码阻塞或重复打包 */
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'zustand'],
          'ui-vendor': ['radix-ui', 'lucide-react', 'sonner'],
          'milkdown-vendor': ['zt-react-milkdown'],
        },
      },
    },
  },
}));
