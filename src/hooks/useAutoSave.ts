import { useCallback, useEffect, useRef } from 'react';
import { tauriStorageAdapter } from '@/services/storage/tauriStorageAdapter';
import { useDocumentStore } from '@/stores/documentStore';
import { usePreferencesStore } from '@/stores/preferencesStore';
import type { DocumentPayload } from '@/types/document';

/** 自动保存默认防抖间隔（毫秒） */
export const AUTO_SAVE_DEBOUNCE_MS = 1000;

/** WYSIWYG 模式在立即保存或 Flush 前等待编辑器内部防抖输出落盘的缓冲时长（毫秒） */
export const WYSIWYG_FLUSH_DELAY_MS = 95;

type SaveTrigger = 'auto' | 'manual';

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
  /** 显式立即保存（取消挂起防抖并等待串行队列收口） */
  saveNow: () => Promise<boolean>;
  /** 在自动保存开启且文档已落盘可写时执行静默 Flush */
  flushAutoSave: () => Promise<boolean>;
  /** 取消尚未触发的自动保存防抖定时器 */
  cancelPendingAutoSave: () => void;
}

function defaultWriteDocument(path: string, content: string): Promise<string> {
  return tauriStorageAdapter.saveDocument(path, content);
}

/** 管理防抖自动保存、单飞串行写入队列、失焦/切后台 Flush 与失败去重 */
export function useAutoSave(options: UseAutoSaveOptions): AutoSaveController {
  const autoSave = usePreferencesStore((state) => state.autoSave);
  const docSessionKey = useDocumentStore((state) => state.docSessionKey);
  const docPath = useDocumentStore((state) => state.activeDoc?.path ?? null);
  const readOnly = useDocumentStore((state) => state.activeDoc?.readOnly ?? false);
  const currentMarkdown = useDocumentStore((state) => state.currentMarkdown);
  const isDirty = useDocumentStore((state) => state.isDirty);
  const saveStatus = useDocumentStore((state) => state.saveStatus);

  const optionsRef = useRef(options);
  optionsRef.current = options;

  const timerRef = useRef<number | null>(null);
  const inFlightRef = useRef<Promise<boolean> | null>(null);
  const queuedFollowUpRef = useRef(false);
  const queuedTriggerRef = useRef<SaveTrigger>('auto');
  const notifiedErrorRef = useRef(false);
  const prevAutoSaveRef = useRef(autoSave);

  const clearDebounceTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const cancelPendingAutoSave = useCallback(() => {
    clearDebounceTimer();
    if (!inFlightRef.current) {
      queuedFollowUpRef.current = false;
      queuedTriggerRef.current = 'auto';
    }
  }, [clearDebounceTimer]);

  const waitForWysiwygFlush = useCallback(async () => {
    if (useDocumentStore.getState().editorMode !== 'wysiwyg') return;
    const delay = optionsRef.current.wysiwygFlushDelayMs ?? WYSIWYG_FLUSH_DELAY_MS;
    if (delay > 0) {
      await new Promise<void>((resolve) => {
        window.setTimeout(resolve, delay);
      });
    }
  }, []);

  const runBackedSaveQueue = useCallback(
    (trigger: SaveTrigger, waitWysiwyg: boolean): Promise<boolean> => {
      clearDebounceTimer();

      // 已有写入在飞时仅标记合并补写，避免 Windows 下并发原子替换触发文件占用冲突
      if (inFlightRef.current) {
        queuedFollowUpRef.current = true;
        if (trigger === 'manual') {
          queuedTriggerRef.current = 'manual';
        }
        return inFlightRef.current;
      }

      const executeLoop = async (): Promise<boolean> => {
        let needWysiwygWait = waitWysiwyg;
        let currentTrigger: SaveTrigger = trigger;

        while (true) {
          queuedFollowUpRef.current = false;
          queuedTriggerRef.current = 'auto';

          if (needWysiwygWait) {
            await waitForWysiwygFlush();
            needWysiwygWait = false;
          }

          const state = useDocumentStore.getState();
          const activeDoc = state.activeDoc;
          if (!activeDoc || !activeDoc.path || activeDoc.readOnly) {
            return false;
          }
          if (!state.isDirty && state.currentMarkdown === state.savedMarkdown) {
            return true;
          }

          const snapshotSessionKey = state.docSessionKey;
          const snapshotPath = activeDoc.path;
          const snapshotContent = state.currentMarkdown;
          const write = optionsRef.current.writeDocument ?? defaultWriteDocument;

          state.setSaveStatus('saving', null);

          try {
            await write(snapshotPath, snapshotContent);
            notifiedErrorRef.current = false;
            useDocumentStore.getState().markSaved(snapshotContent, undefined, {
              expectedSessionKey: snapshotSessionKey,
              expectedPath: snapshotPath,
            });
          } catch (err) {
            const latest = useDocumentStore.getState();
            const isSameDoc =
              latest.docSessionKey === snapshotSessionKey &&
              (latest.activeDoc?.path ?? null) === snapshotPath;
            if (isSameDoc) {
              const message = optionsRef.current.translateError(err);
              latest.setSaveStatus('error', message);
              if (currentTrigger === 'manual' || !notifiedErrorRef.current) {
                notifiedErrorRef.current = true;
                optionsRef.current.onErrorNotice(message);
              }
            }
            return false;
          }

          const after = useDocumentStore.getState();
          const isSameDoc =
            after.docSessionKey === snapshotSessionKey &&
            (after.activeDoc?.path ?? null) === snapshotPath &&
            !after.activeDoc?.readOnly;
          if (!isSameDoc) {
            return true;
          }
          if (!after.isDirty) {
            return true;
          }
          if (!queuedFollowUpRef.current && !usePreferencesStore.getState().autoSave) {
            return true;
          }

          currentTrigger = queuedTriggerRef.current;
        }
      };

      const task = executeLoop().finally(() => {
        inFlightRef.current = null;
        queuedFollowUpRef.current = false;
        queuedTriggerRef.current = 'auto';
      });
      inFlightRef.current = task;
      return task;
    },
    [clearDebounceTimer, waitForWysiwygFlush],
  );

  const saveNow = useCallback(async (): Promise<boolean> => {
    clearDebounceTimer();
    const currentState = useDocumentStore.getState();
    if (!currentState.activeDoc || currentState.activeDoc.readOnly) {
      return false;
    }

    if (currentState.activeDoc.path !== null) {
      return runBackedSaveQueue('manual', true);
    }

    const saveUntitledAs = optionsRef.current.saveUntitledAs;
    if (!saveUntitledAs) return false;

    await waitForWysiwygFlush();
    const latest = useDocumentStore.getState();
    if (!latest.activeDoc || latest.activeDoc.readOnly) return false;
    // 等待缓冲期间若文档已落盘，转入常规串行队列
    if (latest.activeDoc.path !== null) {
      return runBackedSaveQueue('manual', false);
    }

    const snapshotSessionKey = latest.docSessionKey;
    const snapshotContent = latest.currentMarkdown;
    const snapshotName = latest.activeDoc.name;

    try {
      const savedDoc = await saveUntitledAs(snapshotName, snapshotContent, () => {
        const cur = useDocumentStore.getState();
        if (cur.docSessionKey === snapshotSessionKey && cur.activeDoc?.path === null) {
          cur.setSaveStatus('saving', null);
        }
      });
      if (!savedDoc) return false;

      notifiedErrorRef.current = false;
      useDocumentStore.getState().markSaved(
        snapshotContent,
        {
          path: savedDoc.path,
          name: savedDoc.name,
          parentDir: savedDoc.parentDir,
          readOnly: savedDoc.readOnly,
        },
        {
          expectedSessionKey: snapshotSessionKey,
          expectedPath: null,
        },
      );
      await optionsRef.current.onSavedAs?.(savedDoc);
      return true;
    } catch (err) {
      const cur = useDocumentStore.getState();
      if (cur.docSessionKey === snapshotSessionKey) {
        const message = optionsRef.current.translateError(err);
        cur.setSaveStatus('error', message);
        optionsRef.current.onErrorNotice(message);
      }
      return false;
    }
  }, [clearDebounceTimer, runBackedSaveQueue, waitForWysiwygFlush]);

  const flushAutoSave = useCallback(async (): Promise<boolean> => {
    clearDebounceTimer();
    const prefs = usePreferencesStore.getState();
    const docState = useDocumentStore.getState();
    if (
      !prefs.autoSave ||
      !docState.activeDoc ||
      !docState.activeDoc.path ||
      docState.activeDoc.readOnly
    ) {
      return false;
    }
    if (!docState.isDirty && !inFlightRef.current) {
      return true;
    }
    return runBackedSaveQueue('auto', true);
  }, [clearDebounceTimer, runBackedSaveQueue]);

  // 切换或关闭文档时作废上个文档的防抖任务与错误去重标记
  useEffect(() => {
    clearDebounceTimer();
    notifiedErrorRef.current = false;
  }, [clearDebounceTimer, docSessionKey]);

  // 用户产生新编辑时解除上次错误提示去重，允许后续防抖重新尝试
  useEffect(() => {
    notifiedErrorRef.current = false;
  }, [currentMarkdown]);

  // 从关闭切换为开启时，若当前已落盘可写文档有未保存修改，立即触发一次保存
  useEffect(() => {
    const prev = prevAutoSaveRef.current;
    prevAutoSaveRef.current = autoSave;
    if (!prev && autoSave) {
      const docState = useDocumentStore.getState();
      if (
        docState.activeDoc?.path &&
        !docState.activeDoc.readOnly &&
        docState.isDirty
      ) {
        void runBackedSaveQueue('auto', true);
      }
    }
  }, [autoSave, runBackedSaveQueue]);

  // 1000ms 防抖自动保存（仅针对已落盘且可写文档，错误态暂停自动重试）
  useEffect(() => {
    clearDebounceTimer();
    if (!autoSave || !docPath || readOnly || !isDirty || saveStatus === 'error') {
      return;
    }
    if (inFlightRef.current) {
      queuedFollowUpRef.current = true;
      return;
    }
    const delay = optionsRef.current.debounceMs ?? AUTO_SAVE_DEBOUNCE_MS;
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      void runBackedSaveQueue('auto', false);
    }, delay);

    return clearDebounceTimer;
  }, [
    autoSave,
    clearDebounceTimer,
    currentMarkdown,
    docPath,
    docSessionKey,
    isDirty,
    readOnly,
    runBackedSaveQueue,
    saveStatus,
  ]);

  // 窗口失焦与移动端切后台时尽力静默 Flush
  useEffect(() => {
    const handleBestEffortFlush = () => {
      if (!usePreferencesStore.getState().autoSave) return;
      const docState = useDocumentStore.getState();
      if (
        !docState.activeDoc?.path ||
        docState.activeDoc.readOnly ||
        !docState.isDirty ||
        docState.saveStatus === 'error'
      ) {
        return;
      }
      void runBackedSaveQueue('auto', true);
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
  }, [runBackedSaveQueue]);

  // 卸载时清理防抖定时器，避免泄漏
  useEffect(() => clearDebounceTimer, [clearDebounceTimer]);

  return {
    saveNow,
    flushAutoSave,
    cancelPendingAutoSave,
  };
}
