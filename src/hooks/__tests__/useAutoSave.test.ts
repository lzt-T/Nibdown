import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AUTO_SAVE_DEBOUNCE_MS,
  useAutoSave,
  type AutoSaveController,
  type UseAutoSaveOptions,
} from '@/hooks/useAutoSave';
import { useDocumentStore } from '@/stores/documentStore';
import { usePreferencesStore } from '@/stores/preferencesStore';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
}

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function mountAutoSave(options: UseAutoSaveOptions) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  let controller!: AutoSaveController;

  function Harness() {
    controller = useAutoSave(options);
    return null;
  }

  act(() => {
    root.render(createElement(Harness));
  });

  return {
    getController: () => controller,
    unmount: () => {
      act(() => {
        root.unmount();
      });
      container.remove();
    },
  };
}

describe('useAutoSave', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.localStorage.clear();
    useDocumentStore.getState().clearDocument();
    useDocumentStore.getState().setEditorMode('source');
    usePreferencesStore.getState().setAutoSave(true);
  });

  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('auto-saves disk-backed writable document after 1000ms debounce', async () => {
    const writeDocument = vi.fn().mockResolvedValue('D:/Notes/demo.md');
    const onErrorNotice = vi.fn();

    const mounted = mountAutoSave({
      writeDocument,
      translateError: (err) => String(err),
      onErrorNotice,
    });

    act(() => {
      useDocumentStore.getState().openDocument({
        path: 'D:/Notes/demo.md',
        name: 'demo.md',
        parentDir: 'D:/Notes',
        content: 'init',
        readOnly: false,
      });
      useDocumentStore.getState().updateContent('updated');
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTO_SAVE_DEBOUNCE_MS - 10);
    });
    expect(writeDocument).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(writeDocument).toHaveBeenCalledTimes(1);
    expect(writeDocument).toHaveBeenCalledWith('D:/Notes/demo.md', 'updated');
    expect(useDocumentStore.getState().isDirty).toBe(false);
    expect(useDocumentStore.getState().saveStatus).toBe('saved');
    expect(onErrorNotice).not.toHaveBeenCalled();

    mounted.unmount();
  });

  it('skips auto-save for untitled and read-only documents', async () => {
    const writeDocument = vi.fn().mockResolvedValue('unused');
    const mounted = mountAutoSave({
      writeDocument,
      translateError: (err) => String(err),
      onErrorNotice: vi.fn(),
    });

    act(() => {
      useDocumentStore.getState().openUntitled('Untitled.md');
      useDocumentStore.getState().updateContent('draft');
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTO_SAVE_DEBOUNCE_MS + 100);
    });
    expect(writeDocument).not.toHaveBeenCalled();

    act(() => {
      useDocumentStore.getState().openDocument({
        path: 'D:/Notes/ro.md',
        name: 'ro.md',
        parentDir: 'D:/Notes',
        content: 'locked',
        readOnly: true,
      });
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTO_SAVE_DEBOUNCE_MS + 100);
    });
    expect(writeDocument).not.toHaveBeenCalled();

    mounted.unmount();
  });

  it('immediately saves pending edits when toggling auto-save from off to on', async () => {
    usePreferencesStore.getState().setAutoSave(false);
    const writeDocument = vi.fn().mockResolvedValue('D:/Notes/toggle.md');
    const mounted = mountAutoSave({
      writeDocument,
      translateError: (err) => String(err),
      onErrorNotice: vi.fn(),
    });

    act(() => {
      useDocumentStore.getState().openDocument({
        path: 'D:/Notes/toggle.md',
        name: 'toggle.md',
        parentDir: 'D:/Notes',
        content: 'a',
        readOnly: false,
      });
      useDocumentStore.getState().updateContent('b');
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTO_SAVE_DEBOUNCE_MS + 200);
    });
    expect(writeDocument).not.toHaveBeenCalled();

    await act(async () => {
      usePreferencesStore.getState().setAutoSave(true);
    });
    expect(writeDocument).toHaveBeenCalledTimes(1);
    expect(writeDocument).toHaveBeenCalledWith('D:/Notes/toggle.md', 'b');
    expect(useDocumentStore.getState().isDirty).toBe(false);

    mounted.unmount();
  });

  it('serializes overlapping writes and coalesces edits arriving during save', async () => {
    const firstWrite = createDeferred<string>();
    const secondWrite = createDeferred<string>();
    let activeWrites = 0;
    let maxConcurrentWrites = 0;

    const writeDocument = vi.fn((_path: string, content: string) => {
      activeWrites += 1;
      maxConcurrentWrites = Math.max(maxConcurrentWrites, activeWrites);
      const deferred = content === 'v1' ? firstWrite : secondWrite;
      return deferred.promise.finally(() => {
        activeWrites -= 1;
      });
    });

    const mounted = mountAutoSave({
      writeDocument,
      translateError: (err) => String(err),
      onErrorNotice: vi.fn(),
    });

    act(() => {
      useDocumentStore.getState().openDocument({
        path: 'D:/Notes/serial.md',
        name: 'serial.md',
        parentDir: 'D:/Notes',
        content: 'v0',
        readOnly: false,
      });
      useDocumentStore.getState().updateContent('v1');
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTO_SAVE_DEBOUNCE_MS);
    });
    expect(writeDocument).toHaveBeenCalledTimes(1);
    expect(writeDocument).toHaveBeenLastCalledWith('D:/Notes/serial.md', 'v1');

    // 写入 v1 尚未结束时继续输入 v2、v3
    act(() => {
      useDocumentStore.getState().updateContent('v2');
      useDocumentStore.getState().updateContent('v3');
    });
    expect(writeDocument).toHaveBeenCalledTimes(1);

    await act(async () => {
      firstWrite.resolve('D:/Notes/serial.md');
      await Promise.resolve();
    });
    expect(maxConcurrentWrites).toBe(1);
    expect(writeDocument).toHaveBeenCalledTimes(2);
    expect(writeDocument).toHaveBeenLastCalledWith('D:/Notes/serial.md', 'v3');
    expect(useDocumentStore.getState().currentMarkdown).toBe('v3');
    expect(useDocumentStore.getState().isDirty).toBe(true);

    await act(async () => {
      secondWrite.resolve('D:/Notes/serial.md');
      await Promise.resolve();
    });
    expect(useDocumentStore.getState().isDirty).toBe(false);
    expect(useDocumentStore.getState().saveStatus).toBe('saved');

    mounted.unmount();
  });

  it('cancels pending debounce on saveNow and flushes on blur/visibilitychange', async () => {
    const writeDocument = vi.fn().mockResolvedValue('D:/Notes/flush.md');
    const mounted = mountAutoSave({
      writeDocument,
      translateError: (err) => String(err),
      onErrorNotice: vi.fn(),
    });

    act(() => {
      useDocumentStore.getState().openDocument({
        path: 'D:/Notes/flush.md',
        name: 'flush.md',
        parentDir: 'D:/Notes',
        content: '0',
        readOnly: false,
      });
      useDocumentStore.getState().updateContent('1');
    });

    await act(async () => {
      const ok = await mounted.getController().saveNow();
      expect(ok).toBe(true);
    });
    expect(writeDocument).toHaveBeenCalledTimes(1);
    expect(writeDocument).toHaveBeenLastCalledWith('D:/Notes/flush.md', '1');

    // 再推进防抖时间不应重复写入
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTO_SAVE_DEBOUNCE_MS);
    });
    expect(writeDocument).toHaveBeenCalledTimes(1);

    // 窗口失焦触发尽力 Flush
    act(() => {
      useDocumentStore.getState().updateContent('2');
    });
    await act(async () => {
      window.dispatchEvent(new Event('blur'));
      await Promise.resolve();
    });
    expect(writeDocument).toHaveBeenCalledTimes(2);
    expect(writeDocument).toHaveBeenLastCalledWith('D:/Notes/flush.md', '2');

    // 移动端切后台（visibilityState === 'hidden'）触发尽力 Flush
    act(() => {
      useDocumentStore.getState().updateContent('3');
    });
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'hidden',
    });
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await Promise.resolve();
    });
    expect(writeDocument).toHaveBeenCalledTimes(3);
    expect(writeDocument).toHaveBeenLastCalledWith('D:/Notes/flush.md', '3');

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    });

    mounted.unmount();
  });

  it('notifies once on auto-save failure and pauses auto-retry until edit or manual retry', async () => {
    const writeDocument = vi
      .fn()
      .mockRejectedValueOnce(new Error('disk full'))
      .mockResolvedValue('D:/Notes/fail.md');
    const onErrorNotice = vi.fn();

    const mounted = mountAutoSave({
      writeDocument,
      translateError: (err) => (err instanceof Error ? err.message : 'err'),
      onErrorNotice,
    });

    act(() => {
      useDocumentStore.getState().openDocument({
        path: 'D:/Notes/fail.md',
        name: 'fail.md',
        parentDir: 'D:/Notes',
        content: 'old',
        readOnly: false,
      });
      useDocumentStore.getState().updateContent('new');
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTO_SAVE_DEBOUNCE_MS);
    });
    expect(writeDocument).toHaveBeenCalledTimes(1);
    expect(onErrorNotice).toHaveBeenCalledTimes(1);
    expect(onErrorNotice).toHaveBeenCalledWith('disk full');
    expect(useDocumentStore.getState().saveStatus).toBe('error');
    expect(useDocumentStore.getState().isDirty).toBe(true);

    // 失焦或继续等待也不应反复自动重试
    await act(async () => {
      window.dispatchEvent(new Event('blur'));
      await vi.advanceTimersByTimeAsync(AUTO_SAVE_DEBOUNCE_MS * 3);
    });
    expect(writeDocument).toHaveBeenCalledTimes(1);
    expect(onErrorNotice).toHaveBeenCalledTimes(1);

    // 手动重试应恢复成功态
    await act(async () => {
      const ok = await mounted.getController().saveNow();
      expect(ok).toBe(true);
    });
    expect(writeDocument).toHaveBeenCalledTimes(2);
    expect(useDocumentStore.getState().isDirty).toBe(false);
    expect(useDocumentStore.getState().saveStatus).toBe('saved');

    mounted.unmount();
  });
});
