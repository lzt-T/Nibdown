import { useCallback, useEffect, useMemo, useRef } from 'react';
import { tauriStorageAdapter } from '@/services/storage/tauriStorageAdapter';
import { useDocumentStore } from '@/stores/documentStore';
import { usePreferencesStore } from '@/stores/preferencesStore';
import type { DocumentPayload, DocumentTab } from '@/types/document';

/** 自动保存默认防抖间隔（毫秒） */
export const AUTO_SAVE_DEBOUNCE_MS = 1000;

/** WYSIWYG 模式在立即保存或 Flush 前等待编辑器内部防抖输出落盘的缓冲时长（毫秒） */
export const WYSIWYG_FLUSH_DELAY_MS = 95;

type SaveTrigger = 'auto' | 'manual';

interface TabSaveRuntime {
  timer: number | null;
  inFlight: Promise<boolean> | null;
  queuedFollowUp: boolean;
  queuedTrigger: SaveTrigger;
  notifiedError: boolean;
  lastScheduledContent: string | null;
  lastScheduledDelay: number | null;
  lastScheduledSessionKey: number;
  lastObservedContent: string;
  cancelled: boolean;
}

export interface UseAutoSaveOptions {
  /** 写入已落盘文档（默认走 Tauri 原子写入） */
  writeDocument?: (path: string, content: string) => Promise<string>;
  /** 保存未命名文档（返回 null 表示用户取消保存对话框） */
  saveUntitledAs?: (
    suggestedName: string,
    content: string,
    onBeforeWrite: () => void,
  ) => Promise<DocumentPayload | null>;
  /** 未命名文档首次另存为成功后的回调 */
  onSavedAs?: (savedDoc: DocumentPayload) => Promise<void> | void;
  /** 将底层存储错误转为当前语言的友好文案 */
  translateError: (err: unknown) => string;
  /** 展示保存错误通知 */
  onErrorNotice: (message: string) => void;
  /** 可覆盖防抖延迟（便于单元测试） */
  debounceMs?: number;
  /** 可覆盖 WYSIWYG 缓冲延迟（便于单元测试） */
  wysiwygFlushDelayMs?: number;
}

export interface AutoSaveController {
  /** 显式立即保存指定标签（默认当前激活标签） */
  saveNow: (tabId?: string) => Promise<boolean>;
  /** 在自动保存开启且目标标签已落盘可写时执行静默 Flush */
  flushTabAutoSave: (tabId: string) => Promise<boolean>;
  /** 批量静默 Flush 指定标签（省略时刷新所有已落盘可写脏标签） */
  flushTabsAutoSave: (tabIds?: string[]) => Promise<boolean>;
  /** 兼容别名：静默 Flush 当前激活标签 */
  flushAutoSave: () => Promise<boolean>;
  /** 取消指定标签（省略时全部标签）尚未触发的自动保存防抖定时器 */
  cancelPendingAutoSave: (tabIds?: string[]) => void;
}

function defaultWriteDocument(path: string, content: string): Promise<string> {
  return tauriStorageAdapter.saveDocument(path, content);
}

function createRuntime(initialContent = '', sessionKey = 0): TabSaveRuntime {
  return {
    timer: null,
    inFlight: null,
    queuedFollowUp: false,
    queuedTrigger: 'auto',
    notifiedError: false,
    lastScheduledContent: null,
    lastScheduledDelay: null,
    lastScheduledSessionKey: sessionKey,
    lastObservedContent: initialContent,
    cancelled: false,
  };
}

function findTabById(tabId: string): DocumentTab | undefined {
  return useDocumentStore.getState().tabs.find((tab) => tab.id === tabId);
}

function canAutoSaveTab(tab: DocumentTab | undefined): tab is DocumentTab & { path: string } {
  return Boolean(tab && tab.loaded && tab.path && !tab.readOnly);
}

/** 管理按标签 ID 隔离的防抖自动保存、单飞串行写入队列、批量 Flush 与失败去重 */
export function useAutoSave(options: UseAutoSaveOptions): AutoSaveController {
  const autoSave = usePreferencesStore((state) => state.autoSave);
  const autoSaveDelayMs = usePreferencesStore((state) => state.autoSaveDelayMs);
  const tabs = useDocumentStore((state) => state.tabs);

  const optionsRef = useRef(options);
  optionsRef.current = options;

  const runtimesRef = useRef<Map<string, TabSaveRuntime>>(new Map());
  const prevAutoSaveRef = useRef(autoSave);

  const getOrCreateRuntime = useCallback((tabId: string): TabSaveRuntime => {
    let runtime = runtimesRef.current.get(tabId);
    if (!runtime) {
      const tab = findTabById(tabId);
      runtime = createRuntime(tab?.currentMarkdown ?? '', tab?.sessionKey ?? 0);
      runtimesRef.current.set(tabId, runtime);
    }
    return runtime;
  }, []);

  const clearTabTimer = useCallback((runtime: TabSaveRuntime) => {
    if (runtime.timer !== null) {
      window.clearTimeout(runtime.timer);
      runtime.timer = null;
    }
  }, []);

  const cancelPendingAutoSave = useCallback(
    (tabIds?: string[]) => {
      const targets = tabIds ?? Array.from(runtimesRef.current.keys());
      for (const tabId of targets) {
        const runtime = runtimesRef.current.get(tabId);
        if (!runtime) continue;
        clearTabTimer(runtime);
        runtime.lastScheduledContent = null;
        runtime.lastScheduledDelay = null;
        if (!runtime.inFlight) {
          runtime.queuedFollowUp = false;
          runtime.queuedTrigger = 'auto';
        }
      }
    },
    [clearTabTimer],
  );

  const waitForWysiwygFlushIfActive = useCallback(async (tabId: string) => {
    const state = useDocumentStore.getState();
    if (state.activeTabId !== tabId) return;
    const active = state.tabs.find((tab) => tab.id === tabId);
    if (!active || active.editorMode !== 'wysiwyg') return;
    const delay = optionsRef.current.wysiwygFlushDelayMs ?? WYSIWYG_FLUSH_DELAY_MS;
    if (delay > 0) {
      await new Promise<void>((resolve) => {
        window.setTimeout(resolve, delay);
      });
    }
  }, []);

  const runBackedSaveQueue = useCallback(
    (tabId: string, trigger: SaveTrigger, waitWysiwyg: boolean): Promise<boolean> => {
      const runtime = getOrCreateRuntime(tabId);
      clearTabTimer(runtime);

      // 同一标签已有写入在飞时仅标记合并补写，避免 Windows 下并发原子替换触发文件占用冲突
      if (runtime.inFlight) {
        runtime.queuedFollowUp = true;
        if (trigger === 'manual') {
          runtime.queuedTrigger = 'manual';
        }
        return runtime.inFlight;
      }

      const executeLoop = async (): Promise<boolean> => {
        let needWysiwygWait = waitWysiwyg;
        let currentTrigger: SaveTrigger = trigger;

        while (true) {
          runtime.queuedFollowUp = false;
          runtime.queuedTrigger = 'auto';

          if (needWysiwygWait) {
            await waitForWysiwygFlushIfActive(tabId);
            needWysiwygWait = false;
          }

          if (runtime.cancelled) return false;
          const tab = findTabById(tabId);
          if (!canAutoSaveTab(tab)) return false;
          if (!tab.isDirty && tab.currentMarkdown === tab.savedMarkdown) {
            return true;
          }

          const snapshotSessionKey = tab.sessionKey;
          const snapshotPath = tab.path;
          const snapshotContent = tab.currentMarkdown;
          const write = optionsRef.current.writeDocument ?? defaultWriteDocument;

          useDocumentStore.getState().setSaveStatus('saving', null, tabId);

          try {
            await write(snapshotPath, snapshotContent);
            runtime.notifiedError = false;
            runtime.lastScheduledContent = null;
            useDocumentStore.getState().markSaved(snapshotContent, undefined, {
              tabId,
              expectedSessionKey: snapshotSessionKey,
              expectedPath: snapshotPath,
            });
          } catch (err) {
            const latest = findTabById(tabId);
            const isSameDoc =
              !runtime.cancelled &&
              latest &&
              latest.sessionKey === snapshotSessionKey &&
              (latest.path ?? null) === snapshotPath;
            if (isSameDoc) {
              const message = optionsRef.current.translateError(err);
              useDocumentStore.getState().setSaveStatus('error', message, tabId);
              if (currentTrigger === 'manual' || !runtime.notifiedError) {
                runtime.notifiedError = true;
                optionsRef.current.onErrorNotice(message);
              }
            }
            return false;
          }

          const after = findTabById(tabId);
          const isSameDoc =
            !runtime.cancelled &&
            after &&
            after.sessionKey === snapshotSessionKey &&
            (after.path ?? null) === snapshotPath &&
            !after.readOnly;
          if (!isSameDoc || !after.isDirty) {
            return true;
          }
          if (!runtime.queuedFollowUp && !usePreferencesStore.getState().autoSave) {
            return true;
          }

          currentTrigger = runtime.queuedTrigger;
        }
      };

      const task = executeLoop().finally(() => {
        runtime.inFlight = null;
        runtime.queuedFollowUp = false;
        runtime.queuedTrigger = 'auto';
        if (runtime.cancelled) {
          runtimesRef.current.delete(tabId);
        }
      });
      runtime.inFlight = task;
      return task;
    },
    [clearTabTimer, getOrCreateRuntime, waitForWysiwygFlushIfActive],
  );

  const saveNow = useCallback(
    async (explicitTabId?: string): Promise<boolean> => {
      const state = useDocumentStore.getState();
      const targetTabId = explicitTabId ?? state.activeTabId;
      if (!targetTabId) return false;
      const tab = state.tabs.find((item) => item.id === targetTabId);
      if (!tab || !tab.loaded || tab.readOnly) return false;

      const runtime = getOrCreateRuntime(targetTabId);
      clearTabTimer(runtime);

      if (tab.path !== null) {
        return runBackedSaveQueue(targetTabId, 'manual', true);
      }

      const saveUntitledAs = optionsRef.current.saveUntitledAs;
      if (!saveUntitledAs) return false;

      await waitForWysiwygFlushIfActive(targetTabId);
      const latest = findTabById(targetTabId);
      if (!latest || latest.readOnly) return false;
      // 等待缓冲期间若文档已落盘，转入常规串行队列
      if (latest.path !== null) {
        return runBackedSaveQueue(targetTabId, 'manual', false);
      }

      const snapshotSessionKey = latest.sessionKey;
      const snapshotContent = latest.currentMarkdown;
      const snapshotName = latest.name;

      try {
        const savedDoc = await saveUntitledAs(snapshotName, snapshotContent, () => {
          const cur = findTabById(targetTabId);
          if (cur && cur.sessionKey === snapshotSessionKey && cur.path === null) {
            useDocumentStore.getState().setSaveStatus('saving', null, targetTabId);
          }
        });
        if (!savedDoc) return false;

        runtime.notifiedError = false;
        runtime.lastScheduledContent = null;
        useDocumentStore.getState().markSaved(
          snapshotContent,
          {
            path: savedDoc.path,
            name: savedDoc.name,
            parentDir: savedDoc.parentDir,
            readOnly: savedDoc.readOnly,
          },
          {
            tabId: targetTabId,
            expectedSessionKey: snapshotSessionKey,
            expectedPath: null,
          },
        );
        await optionsRef.current.onSavedAs?.(savedDoc);
        return true;
      } catch (err) {
        const cur = findTabById(targetTabId);
        if (cur && cur.sessionKey === snapshotSessionKey) {
          const message = optionsRef.current.translateError(err);
          useDocumentStore.getState().setSaveStatus('error', message, targetTabId);
          optionsRef.current.onErrorNotice(message);
        }
        return false;
      }
    },
    [clearTabTimer, getOrCreateRuntime, runBackedSaveQueue, waitForWysiwygFlushIfActive],
  );

  const flushTabAutoSave = useCallback(
    async (tabId: string): Promise<boolean> => {
      const prefs = usePreferencesStore.getState();
      const tab = findTabById(tabId);
      const runtime = runtimesRef.current.get(tabId);
      if (runtime) clearTabTimer(runtime);
      if (!prefs.autoSave || !canAutoSaveTab(tab)) return false;
      if (!tab.isDirty && !runtime?.inFlight) return true;
      return runBackedSaveQueue(tabId, 'auto', true);
    },
    [clearTabTimer, runBackedSaveQueue],
  );

  const flushTabsAutoSave = useCallback(
    async (tabIds?: string[]): Promise<boolean> => {
      const prefs = usePreferencesStore.getState();
      if (!prefs.autoSave) return false;
      const storeTabs = useDocumentStore.getState().tabs;
      const targetIds = tabIds ?? storeTabs.map((tab) => tab.id);
      const eligible = targetIds.filter((tabId) => {
        const tab = storeTabs.find((item) => item.id === tabId);
        const runtime = runtimesRef.current.get(tabId);
        return (
          canAutoSaveTab(tab) &&
          ((tab.isDirty && tab.saveStatus !== 'error') || Boolean(runtime?.inFlight))
        );
      });
      if (eligible.length === 0) return true;
      const results = await Promise.all(
        eligible.map((tabId) => flushTabAutoSave(tabId)),
      );
      return results.every(Boolean);
    },
    [flushTabAutoSave],
  );

  const flushAutoSave = useCallback(async (): Promise<boolean> => {
    const activeTabId = useDocumentStore.getState().activeTabId;
    if (!activeTabId) return false;
    return flushTabAutoSave(activeTabId);
  }, [flushTabAutoSave]);

  // 维护每个标签独立的防抖定时器与错误去重状态，互不干扰
  useEffect(() => {
    const liveIds = new Set(tabs.map((tab) => tab.id));

    for (const [tabId, runtime] of runtimesRef.current.entries()) {
      if (!liveIds.has(tabId)) {
        clearTabTimer(runtime);
        runtime.cancelled = true;
        if (!runtime.inFlight) {
          runtimesRef.current.delete(tabId);
        }
      }
    }

    const delay = optionsRef.current.debounceMs ?? autoSaveDelayMs;

    for (const tab of tabs) {
      const runtime = getOrCreateRuntime(tab.id);
      runtime.cancelled = false;

      if (runtime.lastScheduledSessionKey !== tab.sessionKey) {
        clearTabTimer(runtime);
        runtime.lastScheduledSessionKey = tab.sessionKey;
        runtime.lastScheduledContent = null;
        runtime.lastScheduledDelay = null;
        runtime.lastObservedContent = tab.currentMarkdown;
        runtime.notifiedError = false;
      } else if (runtime.lastObservedContent !== tab.currentMarkdown) {
        // 用户产生新编辑时解除该标签的错误提示去重
        runtime.lastObservedContent = tab.currentMarkdown;
        runtime.notifiedError = false;
      }

      const shouldSchedule =
        autoSave &&
        canAutoSaveTab(tab) &&
        tab.isDirty &&
        tab.saveStatus !== 'error';

      if (!shouldSchedule) {
        clearTabTimer(runtime);
        runtime.lastScheduledContent = null;
        runtime.lastScheduledDelay = null;
        continue;
      }

      if (runtime.inFlight) {
        runtime.queuedFollowUp = true;
        continue;
      }

      // 仅在该标签内容、防抖延迟发生变化或尚未挂起定时器时重设其防抖，避免影响其他标签节奏
      if (
        runtime.lastScheduledContent !== tab.currentMarkdown ||
        runtime.lastScheduledDelay !== delay ||
        runtime.timer === null
      ) {
        clearTabTimer(runtime);
        runtime.lastScheduledContent = tab.currentMarkdown;
        runtime.lastScheduledDelay = delay;
        runtime.timer = window.setTimeout(() => {
          runtime.timer = null;
          runtime.lastScheduledContent = null;
          runtime.lastScheduledDelay = null;
          void runBackedSaveQueue(tab.id, 'auto', false);
        }, delay);
      }
    }
  }, [autoSave, autoSaveDelayMs, clearTabTimer, getOrCreateRuntime, runBackedSaveQueue, tabs]);

  // 从关闭切换为开启时，立即对所有已落盘可写脏标签触发一次自动保存
  useEffect(() => {
    const prev = prevAutoSaveRef.current;
    prevAutoSaveRef.current = autoSave;
    if (!prev && autoSave) {
      void flushTabsAutoSave();
    }
  }, [autoSave, flushTabsAutoSave]);

  // 窗口失焦与移动端切后台时尽力静默 Flush 所有已落盘可写脏标签
  useEffect(() => {
    const handleBestEffortFlush = () => {
      if (!usePreferencesStore.getState().autoSave) return;
      void flushTabsAutoSave();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        handleBestEffortFlush();
      }
    };

    window.addEventListener('blur', handleBestEffortFlush);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('blur', handleBestEffortFlush);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [flushTabsAutoSave]);

  // 卸载时清理全部防抖定时器，避免泄漏
  useEffect(() => {
    return () => {
      for (const runtime of runtimesRef.current.values()) {
        clearTabTimer(runtime);
        runtime.cancelled = true;
      }
    };
  }, [clearTabTimer]);

  return useMemo(
    () => ({
      saveNow,
      flushTabAutoSave,
      flushTabsAutoSave,
      flushAutoSave,
      cancelPendingAutoSave,
    }),
    [
      cancelPendingAutoSave,
      flushAutoSave,
      flushTabAutoSave,
      flushTabsAutoSave,
      saveNow,
    ],
  );
}
