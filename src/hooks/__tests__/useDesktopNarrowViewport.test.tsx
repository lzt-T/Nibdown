import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DESKTOP_NARROW_MEDIA_QUERY,
  isDesktopNarrowViewport,
  useDesktopNarrowViewport,
} from '@/hooks/useDesktopNarrowViewport';

type MatchMediaChangeListener = (event: MediaQueryListEvent) => void;

/** 挂载 `useDesktopNarrowViewport` 的轻量测试宿主组件 */
function NarrowViewportHarness({ isMobile }: { isMobile: boolean }) {
  const isNarrow = useDesktopNarrowViewport(isMobile);
  return <div data-testid="narrow-state">{String(isNarrow)}</div>;
}

describe('useDesktopNarrowViewport', () => {
  let container: HTMLDivElement;
  let root: Root;
  let originalMatchMedia: typeof window.matchMedia;
  let currentMatches: boolean;
  let listeners: Set<MatchMediaChangeListener>;
  let addSpy: ReturnType<typeof vi.fn>;
  let removeSpy: ReturnType<typeof vi.fn>;

  const emitChange = (nextMatches: boolean) => {
    currentMatches = nextMatches;
    const event = {
      matches: nextMatches,
      media: DESKTOP_NARROW_MEDIA_QUERY,
    } as MediaQueryListEvent;
    for (const listener of listeners) {
      listener(event);
    }
  };

  beforeEach(() => {
    (
      globalThis as typeof globalThis & {
        IS_REACT_ACT_ENVIRONMENT?: boolean;
      }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    originalMatchMedia = window.matchMedia;
    currentMatches = false;
    listeners = new Set();
    addSpy = vi.fn((_type: string, listener: MatchMediaChangeListener) => {
      listeners.add(listener);
    });
    removeSpy = vi.fn((_type: string, listener: MatchMediaChangeListener) => {
      listeners.delete(listener);
    });

    window.matchMedia = vi.fn((query: string) => ({
      matches: currentMatches,
      media: query,
      onchange: null,
      addEventListener: addSpy,
      removeEventListener: removeSpy,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })) as unknown as typeof window.matchMedia;

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    window.matchMedia = originalMatchMedia;
    container.remove();
  });

  it('tracks desktop narrow/wide transitions via matchMedia', () => {
    currentMatches = false;
    expect(isDesktopNarrowViewport()).toBe(false);

    act(() => {
      root.render(<NarrowViewportHarness isMobile={false} />);
    });
    expect(container.textContent).toBe('false');
    expect(window.matchMedia).toHaveBeenCalledWith(DESKTOP_NARROW_MEDIA_QUERY);

    act(() => {
      emitChange(true);
    });
    expect(container.textContent).toBe('true');
    expect(isDesktopNarrowViewport()).toBe(true);

    act(() => {
      emitChange(false);
    });
    expect(container.textContent).toBe('false');
  });

  it('always returns false on mobile platforms and skips matchMedia subscription', () => {
    currentMatches = true;

    act(() => {
      root.render(<NarrowViewportHarness isMobile />);
    });
    expect(container.textContent).toBe('false');
    expect(addSpy).not.toHaveBeenCalled();

    act(() => {
      emitChange(true);
    });
    expect(container.textContent).toBe('false');
  });

  it('cleans up matchMedia listener on unmount', () => {
    act(() => {
      root.render(<NarrowViewportHarness isMobile={false} />);
    });
    expect(addSpy).toHaveBeenCalledTimes(1);
    expect(listeners.size).toBe(1);

    act(() => {
      root.unmount();
    });
    expect(removeSpy).toHaveBeenCalledTimes(1);
    expect(listeners.size).toBe(0);
  });
});
