import { useCallback, useEffect, useRef, useState } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { useDocumentStore } from '@/stores/documentStore';
import { usePreferencesStore } from '@/stores/preferencesStore';

type PendingAction = () => Promise<void> | void;

interface DirtyGuardOptions {
  /** 自动保存开启且为已落盘可写文档时的静默 Flush 回调 */
  flushIfAutoSave?: () => Promise<boolean>;
}

interface DirtyGuardState {
  dialogOpen: boolean;
  busy: boolean;
  runWithGuard: (action: PendingAction) => void;
  handleSaveAndContinue: (saveAction: () => Promise<boolean>) => Promise<void>;
  handleDiscard: () => Promise<void>;
  handleCancel: () => void;
}

/** 拦截未保存状态下的切文件、切工作区、重命名当前文档与桌面端关窗操作 */
export function useDirtyGuard(options?: DirtyGuardOptions): DirtyGuardState {
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const allowCloseRef = useRef(false);
  const flushingRef = useRef(false);
  const flushRef = useRef(options?.flushIfAutoSave);
  flushRef.current = options?.flushIfAutoSave;

  const canSilentlyFlush = useCallback(() => {
    const autoSave = usePreferencesStore.getState().autoSave;
    const activeDoc = useDocumentStore.getState().activeDoc;
    return Boolean(
      autoSave && activeDoc?.path && !activeDoc.readOnly && flushRef.current,
    );
  }, []);

  const runWithGuard = useCallback(
    (action: PendingAction) => {
      const docState = useDocumentStore.getState();
      if (!docState.isDirty && docState.saveStatus !== 'saving') {
        void action();
        return;
      }

      if (canSilentlyFlush()) {
        if (flushingRef.current) return;
        flushingRef.current = true;
        void (async () => {
          try {
            const ok = await flushRef.current?.();
            if (ok && !useDocumentStore.getState().isDirty) {
              await action();
            } else {
              setPendingAction(() => action);
            }
          } finally {
            flushingRef.current = false;
          }
        })();
        return;
      }

      setPendingAction(() => action);
    },
    [canSilentlyFlush],
  );

  const handleSaveAndContinue = useCallback(
    async (saveAction: () => Promise<boolean>) => {
      if (!pendingAction) return;
      setBusy(true);
      try {
        const saved = await saveAction();
        if (saved) {
          const next = pendingAction;
          setPendingAction(null);
          await next();
        }
      } finally {
        setBusy(false);
      }
    },
    [pendingAction],
  );

  const handleDiscard = useCallback(async () => {
    if (!pendingAction) return;
    const next = pendingAction;
    setPendingAction(null);
    await next();
  }, [pendingAction]);

  const handleCancel = useCallback(() => {
    allowCloseRef.current = false;
    setPendingAction(null);
  }, []);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    try {
      const win = getCurrentWindow();
      void win
        .onCloseRequested((event) => {
          if (allowCloseRef.current) return;
          const docState = useDocumentStore.getState();
          if (!docState.isDirty && docState.saveStatus !== 'saving') return;

          event.preventDefault();
          if (flushingRef.current) return;

          const closeAction = async () => {
            allowCloseRef.current = true;
            await win.close();
          };

          if (canSilentlyFlush()) {
            flushingRef.current = true;
            void (async () => {
              try {
                const ok = await flushRef.current?.();
                if (ok && !useDocumentStore.getState().isDirty) {
                  await closeAction();
                } else {
                  setPendingAction(() => closeAction);
                }
              } finally {
                flushingRef.current = false;
              }
            })();
            return;
          }

          setPendingAction(() => closeAction);
        })
        .then((dispose) => {
          unlisten = dispose;
        });
    } catch {
      // 单元测试或非 Tauri 宿主忽略窗口监听
    }
    return () => {
      unlisten?.();
    };
  }, [canSilentlyFlush]);

  return {
    dialogOpen: pendingAction !== null,
    busy,
    runWithGuard,
    handleSaveAndContinue,
    handleDiscard,
    handleCancel,
  };
}
