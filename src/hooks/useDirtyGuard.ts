import { useCallback, useEffect, useRef, useState } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { useDocumentStore } from '@/stores/documentStore';
import { usePreferencesStore } from '@/stores/preferencesStore';
import type { DirtyTabSummary, DocumentTab } from '@/types/document';

type PendingAction = () => Promise<void> | void;

export interface RunWithGuardOptions {
  /** 指定需要检查的标签 ID 集合；省略时检查全部已打开标签 */
  targetTabIds?: string[];
}

interface DirtyGuardOptions {
  /** 自动保存开启时对已落盘可写脏标签执行静默批量 Flush 的回调 */
  flushTabsIfAutoSave?: (tabIds: string[]) => Promise<boolean>;
}

interface DirtyGuardState {
  dialogOpen: boolean;
  dirtyTabs: DirtyTabSummary[];
  busy: boolean;
  runWithGuard: (action: PendingAction, options?: RunWithGuardOptions) => void;
  handleSaveAndContinue: (
    saveTabAction: (tabId: string) => Promise<boolean>,
  ) => Promise<void>;
  handleDiscard: () => Promise<void>;
  handleCancel: () => void;
}

function getTargetedDirtyTabs(targetTabIds?: string[]): DocumentTab[] {
  const { tabs } = useDocumentStore.getState();
  const targetSet = targetTabIds ? new Set(targetTabIds) : null;
  return tabs.filter(
    (tab) =>
      (!targetSet || targetSet.has(tab.id)) &&
      (tab.isDirty || tab.saveStatus === 'saving'),
  );
}

function toDirtySummaries(tabs: DocumentTab[]): DirtyTabSummary[] {
  return tabs.map((tab) => ({ id: tab.id, name: tab.name }));
}

/** 拦截未保存状态下的关标签、重命名脏标签、切工作区、关窗与更新重启操作 */
export function useDirtyGuard(options?: DirtyGuardOptions): DirtyGuardState {
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(
    null,
  );
  const [dirtyTabs, setDirtyTabs] = useState<DirtyTabSummary[]>([]);
  const [busy, setBusy] = useState(false);
  const allowCloseRef = useRef(false);
  const flushingRef = useRef(false);
  const flushRef = useRef(options?.flushTabsIfAutoSave);
  flushRef.current = options?.flushTabsIfAutoSave;

  const evaluateAndExecute = useCallback(
    (
      action: PendingAction,
      targetTabIds: string[] | undefined,
      onBlocked?: () => void,
    ) => {
      const initialDirty = getTargetedDirtyTabs(targetTabIds);
      if (initialDirty.length === 0) {
        void action();
        return;
      }

      onBlocked?.();

      const autoSave = usePreferencesStore.getState().autoSave;
      const flushableIds =
        autoSave && flushRef.current
          ? initialDirty
              .filter((tab) => tab.loaded && tab.path !== null && !tab.readOnly)
              .map((tab) => tab.id)
          : [];

      if (flushableIds.length > 0) {
        if (flushingRef.current) return;
        flushingRef.current = true;
        void (async () => {
          try {
            await flushRef.current?.(flushableIds);
            const remaining = getTargetedDirtyTabs(targetTabIds);
            if (remaining.length === 0) {
              await action();
            } else {
              setDirtyTabs(toDirtySummaries(remaining));
              setPendingAction(() => action);
            }
          } finally {
            flushingRef.current = false;
          }
        })();
        return;
      }

      setDirtyTabs(toDirtySummaries(initialDirty));
      setPendingAction(() => action);
    },
    [],
  );

  const runWithGuard = useCallback(
    (action: PendingAction, guardOptions?: RunWithGuardOptions) => {
      evaluateAndExecute(action, guardOptions?.targetTabIds);
    },
    [evaluateAndExecute],
  );

  const handleSaveAndContinue = useCallback(
    async (saveTabAction: (tabId: string) => Promise<boolean>) => {
      if (!pendingAction) return;
      setBusy(true);
      try {
        const remaining: DirtyTabSummary[] = [];
        let aborted = false;
        for (const item of dirtyTabs) {
          if (aborted) {
            remaining.push(item);
            continue;
          }
          const saved = await saveTabAction(item.id);
          if (!saved) {
            aborted = true;
            remaining.push(item);
          }
        }
        if (remaining.length === 0) {
          const next = pendingAction;
          setDirtyTabs([]);
          setPendingAction(null);
          await next();
        } else {
          setDirtyTabs(remaining);
        }
      } finally {
        setBusy(false);
      }
    },
    [dirtyTabs, pendingAction],
  );

  const handleDiscard = useCallback(async () => {
    if (!pendingAction) return;
    const next = pendingAction;
    setDirtyTabs([]);
    setPendingAction(null);
    await next();
  }, [pendingAction]);

  const handleCancel = useCallback(() => {
    allowCloseRef.current = false;
    setDirtyTabs([]);
    setPendingAction(null);
  }, []);

  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | undefined;
    try {
      const win = getCurrentWindow();
      void win
        .onCloseRequested((event) => {
          if (allowCloseRef.current) return;
          const dirty = getTargetedDirtyTabs();
          if (dirty.length === 0) return;

          event.preventDefault();
          if (flushingRef.current) return;

          const closeAction = async () => {
            allowCloseRef.current = true;
            await win.close();
          };

          evaluateAndExecute(closeAction, undefined);
        })
        .then((dispose) => {
          // 卸载后监听才注册完成时立即释放，避免重复注册
          if (disposed) {
            dispose();
          } else {
            unlisten = dispose;
          }
        });
    } catch {
      // 单元测试或非 Tauri 宿主忽略窗口监听
    }
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [evaluateAndExecute]);

  return {
    dialogOpen: pendingAction !== null,
    dirtyTabs,
    busy,
    runWithGuard,
    handleSaveAndContinue,
    handleDiscard,
    handleCancel,
  };
}
