import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDirtyGuard } from '@/hooks/useDirtyGuard';
import { useDocumentStore } from '@/stores/documentStore';
import { usePreferencesStore } from '@/stores/preferencesStore';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

function mountDirtyGuard(flushIfAutoSave?: () => Promise<boolean>) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  let guard!: ReturnType<typeof useDirtyGuard>;

  function Harness() {
    guard = useDirtyGuard({ flushIfAutoSave });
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

  it('flushes silently and runs action when auto-save is enabled for a backed document', async () => {
    const flushIfAutoSave = vi.fn(async () => {
      useDocumentStore.getState().markSaved('edited');
      return true;
    });
    const nextAction = vi.fn();

    const mounted = mountDirtyGuard(flushIfAutoSave);
    act(() => {
      useDocumentStore.getState().openDocument({
        path: 'D:/Notes/a.md',
        name: 'a.md',
        parentDir: 'D:/Notes',
        content: 'init',
        readOnly: false,
      });
      useDocumentStore.getState().updateContent('edited');
    });

    await act(async () => {
      mounted.getGuard().runWithGuard(nextAction);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(flushIfAutoSave).toHaveBeenCalledTimes(1);
    expect(nextAction).toHaveBeenCalledTimes(1);
    expect(mounted.getGuard().dialogOpen).toBe(false);

    mounted.unmount();
  });

  it('falls back to UnsavedDialog when silent flush fails', async () => {
    const flushIfAutoSave = vi.fn(async () => false);
    const nextAction = vi.fn();

    const mounted = mountDirtyGuard(flushIfAutoSave);
    act(() => {
      useDocumentStore.getState().openDocument({
        path: 'D:/Notes/a.md',
        name: 'a.md',
        parentDir: 'D:/Notes',
        content: 'init',
        readOnly: false,
      });
      useDocumentStore.getState().updateContent('edited');
    });

    await act(async () => {
      mounted.getGuard().runWithGuard(nextAction);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(flushIfAutoSave).toHaveBeenCalledTimes(1);
    expect(nextAction).not.toHaveBeenCalled();
    expect(mounted.getGuard().dialogOpen).toBe(true);

    mounted.unmount();
  });

  it('opens UnsavedDialog directly when auto-save is disabled or document is untitled', () => {
    const flushIfAutoSave = vi.fn(async () => true);
    const nextAction = vi.fn();

    const mounted = mountDirtyGuard(flushIfAutoSave);

    // 手动模式
    act(() => {
      usePreferencesStore.getState().setAutoSave(false);
      useDocumentStore.getState().openDocument({
        path: 'D:/Notes/a.md',
        name: 'a.md',
        parentDir: 'D:/Notes',
        content: 'init',
        readOnly: false,
      });
      useDocumentStore.getState().updateContent('edited');
      mounted.getGuard().runWithGuard(nextAction);
    });
    expect(flushIfAutoSave).not.toHaveBeenCalled();
    expect(nextAction).not.toHaveBeenCalled();
    expect(mounted.getGuard().dialogOpen).toBe(true);

    act(() => {
      mounted.getGuard().handleCancel();
      usePreferencesStore.getState().setAutoSave(true);
      useDocumentStore.getState().openUntitled('Untitled.md');
      useDocumentStore.getState().updateContent('draft');
      mounted.getGuard().runWithGuard(nextAction);
    });
    expect(flushIfAutoSave).not.toHaveBeenCalled();
    expect(nextAction).not.toHaveBeenCalled();
    expect(mounted.getGuard().dialogOpen).toBe(true);

    mounted.unmount();
  });
});
