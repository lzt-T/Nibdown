import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/** Vite 构建与 Tauri 开发服务器配置 */
export default defineConfig(() => ({
  plugins: [react()],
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
        /** 拆分编辑器与 React 核心包，避免首屏外壳被大块同步代码阻塞 */
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'zustand'],
          'milkdown-vendor': ['zt-react-milkdown'],
        },
      },
    },
  },
}));
