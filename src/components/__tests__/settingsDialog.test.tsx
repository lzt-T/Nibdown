import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsDialog } from '@/components/SettingsDialog';
import { usePreferencesStore } from '@/stores/preferencesStore';

describe('SettingsDialog', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (
      globalThis as typeof globalThis & {
        IS_REACT_ACT_ENVIRONMENT?: boolean;
      }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    window.localStorage.clear();
    usePreferencesStore.setState({
      theme: 'system',
      locale: 'zh-CN',
      editorFontSize: 16,
      editorPageWidth: 'standard',
      defaultEditorMode: 'wysiwyg',
      sourceLineWrap: true,
      sourceShowLineNumbers: false,
      autoSave: true,
      autoSaveDelayMs: 1000,
      restoreLastSession: true,
      autoCheckUpdate: true,
      recentWorkspaces: [{ path: 'D:/Notes', name: 'Notes', openedAt: 1 }],
      recentFiles: [{ path: 'D:/Notes/a.md', name: 'a.md', openedAt: 1 }],
    });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    document.body.innerHTML = '';
  });

  function clickTab(label: string) {
    const tab = Array.from(document.body.querySelectorAll('[role="tab"]')).find(
      (el) => el.textContent?.includes(label),
    ) as HTMLButtonElement | undefined;
    expect(tab).toBeDefined();
    act(() => {
      tab?.click();
    });
  }

  it('renders desktop two-pane dialog with desktop-only controls, clear recent history, and update handoff', () => {
    const onCheckForUpdate = vi.fn();
    const onClearedRecent = vi.fn();

    act(() => {
      root.render(
        <SettingsDialog
          open
          onOpenChange={() => undefined}
          isMobile={false}
          currentVersion="0.3.2"
          hasUnreadUpdate
          onCheckForUpdate={onCheckForUpdate}
          onClearedRecent={onClearedRecent}
        />,
      );
    });

    expect(document.body.querySelector('[data-slot="dialog-content"]')).not.toBeNull();
    expect(document.body.textContent).toContain('通用');
    expect(document.body.textContent).toContain('编辑器');
    expect(document.body.textContent).toContain('文件与保存');
    expect(document.body.textContent).toContain('关于与更新');

    // 编辑器栏目应展示桌面端专属阅读行宽
    clickTab('编辑器');
    expect(document.body.textContent).toContain('阅读行宽');
    expect(document.body.textContent).toContain('正文字号');

    // 文件与保存栏目应允许清空最近记录并同步禁用按钮
    clickTab('文件与保存');
    expect(document.body.textContent).toContain('清空最近记录');
    const clearBtn = Array.from(document.body.querySelectorAll('button')).find(
      (el) => el.textContent?.trim() === '清空',
    ) as HTMLButtonElement | undefined;
    expect(clearBtn).toBeDefined();
    act(() => {
      clearBtn?.click();
    });
    expect(usePreferencesStore.getState().recentWorkspaces).toEqual([]);
    expect(usePreferencesStore.getState().recentFiles).toEqual([]);
    expect(onClearedRecent).toHaveBeenCalledTimes(1);
    expect(clearBtn?.disabled).toBe(true);

    // 关于与更新栏目应展示版本号、快捷键速查与未读更新提示点，并支持手动检查更新
    clickTab('关于与更新');
    expect(document.body.textContent).toContain('Nibdown v0.3.2');
    expect(document.body.textContent).toContain('常用快捷键');
    const checkBtn = Array.from(document.body.querySelectorAll('button')).find(
      (el) => el.textContent?.includes('检查更新'),
    ) as HTMLButtonElement | undefined;
    expect(checkBtn).toBeDefined();
    expect(checkBtn?.querySelector('.bg-accent-brand')).not.toBeNull();
    act(() => {
      checkBtn?.click();
    });
    expect(onCheckForUpdate).toHaveBeenCalledTimes(1);
  });

  it('renders mobile bottom sheet and hides desktop-only controls', () => {
    act(() => {
      root.render(
        <SettingsDialog
          open
          onOpenChange={() => undefined}
          isMobile
          currentVersion="0.3.2"
          hasUnreadUpdate={false}
          onCheckForUpdate={() => undefined}
        />,
      );
    });

    const sheet = document.body.querySelector('[data-side="bottom"]');
    expect(sheet).not.toBeNull();

    clickTab('编辑器');
    expect(document.body.textContent).toContain('正文字号');
    expect(document.body.textContent).not.toContain('阅读行宽');
    expect(document.body.textContent).toContain('源码自动换行');

    clickTab('文件与保存');
    expect(document.body.textContent).toContain('自动保存');
    expect(document.body.textContent).toContain('恢复上次打开的标签页');
    expect(document.body.textContent).not.toContain('清空最近记录');

    clickTab('关于与更新');
    expect(document.body.textContent).toContain('Nibdown v0.3.2');
    expect(document.body.textContent).not.toContain('常用快捷键');
  });
});
