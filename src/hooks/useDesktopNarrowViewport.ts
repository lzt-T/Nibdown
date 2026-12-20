import { useEffect, useState } from 'react';

/** 桌面窄窗响应式断点媒体查询（与编辑区及 zt-react-milkdown 的 767px 断点保持一致） */
export const DESKTOP_NARROW_MEDIA_QUERY = '(max-width: 767px)';

/** 同步检测当前视口是否处于窄窗宽度范围（在无 matchMedia 的环境中安全返回 false） */
export function isDesktopNarrowViewport(): boolean {
  if (
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function'
  ) {
    return false;
  }
  return window.matchMedia(DESKTOP_NARROW_MEDIA_QUERY).matches;
}

/** 监听桌面端视口是否窄于 768px；移动端平台（isMobile=true）始终返回 false 以解耦平台能力与窗口宽度 */
export function useDesktopNarrowViewport(isMobile: boolean): boolean {
  const [isNarrow, setIsNarrow] = useState<boolean>(
    () => !isMobile && isDesktopNarrowViewport(),
  );

  useEffect(() => {
    if (
      isMobile ||
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      setIsNarrow(false);
      return;
    }

    const mediaQuery = window.matchMedia(DESKTOP_NARROW_MEDIA_QUERY);
    setIsNarrow(mediaQuery.matches);

    const handleChange = (event: MediaQueryListEvent) => {
      setIsNarrow(event.matches);
    };

    // 兼容较旧 WebView（如 macOS 11 / iOS 14 Safari）可能仅支持 addListener
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange);
      return () => {
        mediaQuery.removeEventListener('change', handleChange);
      };
    }

    mediaQuery.addListener(handleChange);
    return () => {
      mediaQuery.removeListener(handleChange);
    };
  }, [isMobile]);

  return isMobile ? false : isNarrow;
}
