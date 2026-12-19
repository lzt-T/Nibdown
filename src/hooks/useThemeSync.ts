import { useEffect } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { setSystemBarTheme } from '@/services/systemUi/systemUiService';
import { usePreferencesStore } from '@/stores/preferencesStore';

/** 同步系统深浅色监听、DOM 主题属性与 Tauri 原生窗口主题 */
export function useThemeSync(): void {
  const theme = usePreferencesStore((state) => state.theme);
  const resolvedTheme = usePreferencesStore((state) => state.resolvedTheme);
  const setResolvedTheme = usePreferencesStore((state) => state.setResolvedTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
    // 同步 Android 系统状态栏与导航栏图标明暗极性（非 Android/非 Tauri 内部静默忽略）
    void setSystemBarTheme(resolvedTheme);
    // 同步原生窗口主题（移动端、无窗口接口或 Linux 窗口管理器不支持时安全忽略）
    try {
      const win = getCurrentWindow();
      void win.setTheme(theme === 'system' ? null : resolvedTheme).catch(() => {
        // 部分 Linux 窗口管理器不支持动态切换原生窗口主题时静默降级
      });
    } catch {
      // 非桌面窗口宿主环境忽略
    }
  }, [theme, resolvedTheme]);

  useEffect(() => {
    if (theme !== 'system' || typeof window.matchMedia !== 'function') {
      return;
    }
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    setResolvedTheme(media.matches ? 'dark' : 'light');

    const handleChange = (event: MediaQueryListEvent) => {
      setResolvedTheme(event.matches ? 'dark' : 'light');
    };
    media.addEventListener('change', handleChange);
    return () => {
      media.removeEventListener('change', handleChange);
    };
  }, [theme, setResolvedTheme]);
}
