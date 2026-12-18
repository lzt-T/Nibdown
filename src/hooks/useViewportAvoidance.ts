import { useEffect } from 'react';

/** 监听移动端 `visualViewport` 变化，动态更新可用视口高度与软键盘偏移量 */
export function useViewportAvoidance(enabled: boolean): void {
  useEffect(() => {
    const root = document.documentElement;
    if (!enabled || !window.visualViewport) {
      root.style.setProperty('--nb-viewport-height', '100dvh');
      root.style.setProperty('--nb-keyboard-offset', '0px');
      return;
    }

    const viewport = window.visualViewport;
    const syncViewport = () => {
      const keyboardOffset = Math.max(
        0,
        window.innerHeight - viewport.height - viewport.offsetTop,
      );
      root.style.setProperty('--nb-viewport-height', `${viewport.height}px`);
      root.style.setProperty('--nb-keyboard-offset', `${keyboardOffset}px`);
    };

    syncViewport();
    viewport.addEventListener('resize', syncViewport);
    viewport.addEventListener('scroll', syncViewport);
    return () => {
      viewport.removeEventListener('resize', syncViewport);
      viewport.removeEventListener('scroll', syncViewport);
    };
  }, [enabled]);
}
