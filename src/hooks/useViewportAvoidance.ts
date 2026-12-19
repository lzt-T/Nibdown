import { useEffect } from 'react';
import {
  applyNativeSafeAreaInsets,
  getSafeAreaInsets,
} from '@/services/systemUi/systemUiService';

/** 监听移动端 `visualViewport` 变化，动态更新可用视口高度、软键盘偏移量与原生安全区兜底值 */
export function useViewportAvoidance(enabled: boolean): void {
  // 移动端启用时主动拉取一次原生安全区，防止冷启动或热重载错过首次 insets 推送
  useEffect(() => {
    if (!enabled) {
      return;
    }
    let cancelled = false;
    void getSafeAreaInsets().then((insets) => {
      if (!cancelled && insets) {
        applyNativeSafeAreaInsets(insets, document.documentElement);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [enabled]);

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
