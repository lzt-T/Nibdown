import { useEffect } from 'react';

interface KeyboardShortcutHandlers {
  onSave: () => void;
  onOpenFile: () => void;
  onToggleOutline?: () => void;
}

/** 全局键盘快捷键监听（保存 Ctrl/Cmd+S、打开文件 Ctrl/Cmd+O、切换大纲 Ctrl/Cmd+Shift+L） */
export function useKeyboardShortcuts({
  onSave,
  onOpenFile,
  onToggleOutline,
}: KeyboardShortcutHandlers): void {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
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
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onSave, onOpenFile, onToggleOutline]);
}
