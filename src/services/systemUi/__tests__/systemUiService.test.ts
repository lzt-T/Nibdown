import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyNativeSafeAreaInsets,
  getSafeAreaInsets,
  normalizeSafeAreaInsets,
  setSystemBarTheme,
} from '@/services/systemUi/systemUiService';

const invokeMock = vi.fn();

vi.mock('@tauri-apps/api/core', () => ({
  invoke: (...args: unknown[]) => invokeMock(...args),
}));

/** 设置或清除测试窗口上的 Tauri 运行时标记 */
function setTauriRuntimeFlag(enabled: boolean): void {
  const win = window as Window & { __TAURI_INTERNALS__?: object };
  if (enabled) {
    win.__TAURI_INTERNALS__ = {};
  } else {
    delete win.__TAURI_INTERNALS__;
  }
}

describe('systemUiService', () => {
  beforeEach(() => {
    invokeMock.mockReset();
    setTauriRuntimeFlag(false);
    document.documentElement.removeAttribute('style');
  });

  afterEach(() => {
    setTauriRuntimeFlag(false);
  });

  it('skips native IPC outside Tauri runtime', async () => {
    await setSystemBarTheme('light');
    const insets = await getSafeAreaInsets();
    expect(invokeMock).not.toHaveBeenCalled();
    expect(insets).toBeNull();
  });

  it('forwards resolved theme to native command and swallows failures', async () => {
    setTauriRuntimeFlag(true);
    invokeMock.mockResolvedValueOnce(undefined);
    await setSystemBarTheme('dark');
    expect(invokeMock).toHaveBeenCalledWith('set_system_bar_theme', {
      resolvedTheme: 'dark',
    });

    invokeMock.mockRejectedValueOnce(new Error('unsupported'));
    await expect(setSystemBarTheme('light')).resolves.toBeUndefined();
  });

  it('normalizes valid safe-area payloads and rejects invalid ones', async () => {
    expect(
      normalizeSafeAreaInsets({ top: 32.1, right: 0, bottom: 48, left: 16.4 }),
    ).toEqual({ top: 33, right: 0, bottom: 48, left: 17 });
    expect(normalizeSafeAreaInsets(null)).toBeNull();
    expect(
      normalizeSafeAreaInsets({ top: -1, right: 0, bottom: 20, left: 0 }),
    ).toBeNull();
    expect(
      normalizeSafeAreaInsets({ top: 10, right: '0', bottom: 20, left: 0 }),
    ).toBeNull();

    setTauriRuntimeFlag(true);
    invokeMock.mockResolvedValueOnce({ top: 28, right: 0, bottom: 44, left: 0 });
    await expect(getSafeAreaInsets()).resolves.toEqual({
      top: 28,
      right: 0,
      bottom: 44,
      left: 0,
    });

    invokeMock.mockResolvedValueOnce(null);
    await expect(getSafeAreaInsets()).resolves.toBeNull();

    invokeMock.mockRejectedValueOnce(new Error('ipc failed'));
    await expect(getSafeAreaInsets()).resolves.toBeNull();
  });

  it('applies native safe-area custom properties onto root element', () => {
    applyNativeSafeAreaInsets(
      { top: 32, right: 12, bottom: 48, left: 8 },
      document.documentElement,
    );
    const style = document.documentElement.style;
    expect(style.getPropertyValue('--nb-native-safe-top')).toBe('32px');
    expect(style.getPropertyValue('--nb-native-safe-right')).toBe('12px');
    expect(style.getPropertyValue('--nb-native-safe-bottom')).toBe('48px');
    expect(style.getPropertyValue('--nb-native-safe-left')).toBe('8px');
  });
});
