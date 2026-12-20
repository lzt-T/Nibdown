import { useEffect } from 'react';

interface KeyboardShortcutHandlers {
  hasOpenTabs?: boolean;
  onSave: () => void;
  onOpenFile: () => void;
  onToggleOutline?: () => void;
  onCloseTab?: () => void;
  onNextTab?: () => void;
  onPrevTab?: () => void;
  onJumpToTab?: (oneBasedIndex: number) => void;
  onOpenSettings?: () => void;
}

/** 全局键盘快捷键监听（保存、打开、设置、大纲及多标签关闭/轮切/数字直达） */
export function useKeyboardShortcuts({
  hasOpenTabs = false,
  onSave,
  onOpenFile,
  onToggleOutline,
  onCloseTab,
  onNextTab,
  onPrevTab,
  onJumpToTab,
  onOpenSettings,
}: KeyboardShortcutHandlers): void {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // Ctrl+Tab / Ctrl+Shift+Tab 统一使用 Ctrl 修饰，避开 macOS 系统 Cmd+Tab 切换应用
      if (
        event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        event.key === 'Tab' &&
        hasOpenTabs
      ) {
        if (event.shiftKey && onPrevTab) {
          event.preventDefault();
          onPrevTab();
        } else if (!event.shiftKey && onNextTab) {
          event.preventDefault();
          onNextTab();
        }
        return;
      }

      const mod = event.ctrlKey || event.metaKey;
      if (!mod || event.altKey) return;

      const key = event.key.toLowerCase();
      if (event.shiftKey) {
        // 避开 zt-react-milkdown 在 modShift 模式下已占用的 Mod+Shift+O 有序列表快捷键
        if (key === 'l' && onToggleOutline) {
          event.preventDefault();
          onToggleOutline();
        }
        return;
      }

      if (key === 's') {
        event.preventDefault();
        onSave();
      } else if (key === 'o') {
        event.preventDefault();
        onOpenFile();
      } else if (key === 'w' && hasOpenTabs && onCloseTab) {
        // 在捕获阶段拦截，防止宿主 WebView 直接关闭窗口
        event.preventDefault();
        onCloseTab();
      } else if (/^[1-9]$/.test(key) && hasOpenTabs && onJumpToTab) {
        event.preventDefault();
        onJumpToTab(Number(key));
      } else if (event.key === ',' && onOpenSettings) {
        event.preventDefault();
        onOpenSettings();
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
    };
  }, [
    hasOpenTabs,
    onCloseTab,
    onJumpToTab,
    onNextTab,
    onOpenFile,
    onOpenSettings,
    onPrevTab,
    onSave,
    onToggleOutline,
  ]);
}
