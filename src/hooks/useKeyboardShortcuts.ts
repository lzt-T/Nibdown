import { useEffect } from 'react';

interface KeyboardShortcutHandlers {
  onSave: () => void;
  onOpenFile: () => void;
}

/** 全局键盘快捷键监听（保存 Ctrl/Cmd+S、打开文件 Ctrl/Cmd+O） */
export function useKeyboardShortcuts({
  onSave,
  onOpenFile,
}: KeyboardShortcutHandlers): void {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      if (!mod || event.altKey || event.shiftKey) return;

      const key = event.key.toLowerCase();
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
  }, [onSave, onOpenFile]);
}
