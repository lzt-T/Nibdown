import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useThemeSync } from '@/hooks/useThemeSync';
import { useViewportAvoidance } from '@/hooks/useViewportAvoidance';
import { usePreferencesStore } from '@/stores/preferencesStore';

const setSystemBarThemeMock = vi.fn();
const getSafeAreaInsetsMock = vi.fn();

vi.mock('@/services/systemUi/systemUiService', async () => {
  const actual = await vi.importActual<
    typeof import('@/services/systemUi/systemUiService')
  >('@/services/systemUi/systemUiService');
  return {
    ...actual,
    setSystemBarTheme: (...args: unknown[]) => setSystemBarThemeMock(...args),
    getSafeAreaInsets: (...args: unknown[]) => getSafeAreaInsetsMock(...args),
  };
});

/** 挂载 `useThemeSync` 的轻量测试宿主组件 */
function ThemeSyncHarness() {
  useThemeSync();
  return null;
}

/** 挂载 `useViewportAvoidance` 的轻量测试宿主组件 */
function ViewportAvoidanceHarness({ enabled }: { enabled: boolean }) {
  useViewportAvoidance(enabled);
  return null;
}

describe('system UI hooks', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (
      globalThis as typeof globalThis & {
        IS_REACT_ACT_ENVIRONMENT?: boolean;
      }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    setSystemBarThemeMock.mockReset();
    setSystemBarThemeMock.mockResolvedValue(undefined);
    getSafeAreaInsetsMock.mockReset();
    getSafeAreaInsetsMock.mockResolvedValue(null);
    document.documentElement.removeAttribute('style');
    document.documentElement.removeAttribute('data-theme');
    usePreferencesStore.setState({ theme: 'light', resolvedTheme: 'light' });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it('syncs system bar polarity on mount and theme changes', () => {
    act(() => {
      root.render(<ThemeSyncHarness />);
    });
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(setSystemBarThemeMock).toHaveBeenCalledWith('light');

    act(() => {
      usePreferencesStore.setState({ theme: 'dark', resolvedTheme: 'dark' });
    });
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(setSystemBarThemeMock).toHaveBeenLastCalledWith('dark');
  });

  it('fetches and applies native safe-area insets only when mobile avoidance is enabled', async () => {
    act(() => {
      root.render(<ViewportAvoidanceHarness enabled={false} />);
    });
    expect(getSafeAreaInsetsMock).not.toHaveBeenCalled();

    getSafeAreaInsetsMock.mockResolvedValueOnce({
      top: 30,
      right: 0,
      bottom: 48,
      left: 0,
    });
    await act(async () => {
      root.render(<ViewportAvoidanceHarness enabled />);
      await Promise.resolve();
    });
    expect(getSafeAreaInsetsMock).toHaveBeenCalledTimes(1);
    expect(
      document.documentElement.style.getPropertyValue('--nb-native-safe-top'),
    ).toBe('30px');
    expect(
      document.documentElement.style.getPropertyValue(
        '--nb-native-safe-bottom',
      ),
    ).toBe('48px');
  });

  it('ignores stale safe-area responses after unmount', async () => {
    let resolvePending!: (
      value: { top: number; right: number; bottom: number; left: number } | null,
    ) => void;
    getSafeAreaInsetsMock.mockReturnValueOnce(
      new Promise((resolve) => {
        resolvePending = resolve;
      }),
    );

    act(() => {
      root.render(<ViewportAvoidanceHarness enabled />);
    });
    act(() => {
      root.unmount();
    });
    await act(async () => {
      resolvePending({ top: 99, right: 0, bottom: 99, left: 0 });
      await Promise.resolve();
    });
    expect(
      document.documentElement.style.getPropertyValue(
        '--nb-native-safe-bottom',
      ),
    ).toBe('');
  });
});
