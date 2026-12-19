import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDirtyGuard } from '@/hooks/useDirtyGuard';
import { useDocumentStore } from '@/stores/documentStore';
import { usePreferencesStore } from '@/stores/preferencesStore';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

function mountDirtyGuard(flushTabsIfAutoSave?: (tabIds: string[]) => Promise<boolean>) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  let guard!: ReturnType<typeof useDirtyGuard>;

  function Harness() {
    guard = useDirtyGuard({ flushTabsIfAutoSave });
    return null;
  }

  act(() => {
    root.render(createElement(Harness));
  });

  return {
    getGuard: () => guard,
    unmount: () => {
      act(() => {
        root.unmount();
      });
      container.remove();
    },
  };
}

describe('useDirtyGuard', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useDocumentStore.getState().clearDocument();
    usePreferencesStore.getState().setAutoSave(true);
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('flushes targeted backed dirty tabs silently and runs action when auto-save is enabled', async () => {
    const flushTabsIfAutoSave = vi.fn(async (tabIds: string[]) => {
      for (const tabId of tabIds) {
        useDocumentStore.getState().markSaved('edited', undefined, { tabId });
      }
      return true;
    });
    const nextAction = vi.fn();

    const mounted = mountDirtyGuard(flushTabsIfAutoSave);
    let idA = '';
    act(() => {
      idA = useDocumentStore.getState().openDocument({
        path: 'D:/Notes/a.md',
        name: 'a.md',
        parentDir: 'D:/Notes',
        content: 'init',
        readOnly: false,
      });
      useDocumentStore.getState().updateContent('edited', idA);
      // 另一个未命名脏标签不在 targetTabIds 内，不应阻止关闭 A
      const idB = useDocumentStore.getState().openUntitled('Untitled.md');
      useDocumentStore.getState().updateContent('draft', idB);
    });

    await act(async () => {
      mounted.getGuard().runWithGuard(nextAction, { targetTabIds: [idA] });
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(flushTabsIfAutoSave).toHaveBeenCalledWith([idA]);
    expect(nextAction).toHaveBeenCalledTimes(1);
    expect(mounted.getGuard().dialogOpen).toBe(false);

    mounted.unmount();
  });

  it('flushes backed tabs and prompts only for remaining dirty/untitled tabs', async () => {
    const flushTabsIfAutoSave = vi.fn(async (tabIds: string[]) => {
      for (const tabId of tabIds) {
        useDocumentStore.getState().markSaved('edited-a', undefined, { tabId });
      }
      return true;
    });
    const nextAction = vi.fn();

    const mounted = mountDirtyGuard(flushTabsIfAutoSave);
    let idA = '';
    let idUntitled = '';
    act(() => {
      idA = useDocumentStore.getState().openDocument({
        path: 'D:/Notes/a.md',
        name: 'a.md',
        parentDir: 'D:/Notes',
        content: 'init',
        readOnly: false,
      });
      useDocumentStore.getState().updateContent('edited-a', idA);
      idUntitled = useDocumentStore.getState().openUntitled('Draft.md');
      useDocumentStore.getState().updateContent('draft', idUntitled);
    });

    await act(async () => {
      mounted.getGuard().runWithGuard(nextAction);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(flushTabsIfAutoSave).toHaveBeenCalledWith([idA]);
    expect(nextAction).not.toHaveBeenCalled();
    expect(mounted.getGuard().dialogOpen).toBe(true);
    expect(mounted.getGuard().dirtyTabs).toEqual([
      { id: idUntitled, name: 'Draft.md' },
    ]);

    mounted.unmount();
  });

  it('falls back to UnsavedDialog when silent flush fails and saves sequentially on confirm', async () => {
    const flushTabsIfAutoSave = vi.fn(async () => false);
    const nextAction = vi.fn();

    const mounted = mountDirtyGuard(flushTabsIfAutoSave);
    let idA = '';
    let idB = '';
    act(() => {
      idA = useDocumentStore.getState().openDocument({
        path: 'D:/Notes/a.md',
        name: 'a.md',
        parentDir: 'D:/Notes',
        content: 'init',
        readOnly: false,
      });
      useDocumentStore.getState().updateContent('edited-a', idA);
      idB = useDocumentStore.getState().openDocument({
        path: 'D:/Notes/b.md',
        name: 'b.md',
        parentDir: 'D:/Notes',
        content: 'init',
        readOnly: false,
      });
      useDocumentStore.getState().updateContent('edited-b', idB);
    });

    await act(async () => {
      mounted.getGuard().runWithGuard(nextAction);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mounted.getGuard().dialogOpen).toBe(true);
    expect(mounted.getGuard().dirtyTabs).toHaveLength(2);

    // 模拟第一项保存成功、第二项失败：保留未成功的第二项并阻止继续
    const saveTab = vi
      .fn()
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);

    await act(async () => {
      await mounted.getGuard().handleSaveAndContinue(saveTab);
    });
    expect(nextAction).not.toHaveBeenCalled();
    expect(mounted.getGuard().dirtyTabs).toEqual([{ id: idB, name: 'b.md' }]);

    await act(async () => {
      await mounted.getGuard().handleSaveAndContinue(saveTab);
    });
    expect(nextAction).toHaveBeenCalledTimes(1);
    expect(mounted.getGuard().dialogOpen).toBe(false);

    mounted.unmount();
  });

  it('opens UnsavedDialog directly when auto-save is disabled', () => {
    const flushTabsIfAutoSave = vi.fn(async () => true);
    const nextAction = vi.fn();

    const mounted = mountDirtyGuard(flushTabsIfAutoSave);
    act(() => {
      usePreferencesStore.getState().setAutoSave(false);
      const id = useDocumentStore.getState().openDocument({
        path: 'D:/Notes/a.md',
        name: 'a.md',
        parentDir: 'D:/Notes',
        content: 'init',
        readOnly: false,
      });
      useDocumentStore.getState().updateContent('edited', id);
      mounted.getGuard().runWithGuard(nextAction);
    });
    expect(flushTabsIfAutoSave).not.toHaveBeenCalled();
    expect(nextAction).not.toHaveBeenCalled();
    expect(mounted.getGuard().dialogOpen).toBe(true);

    mounted.unmount();
  });
});
