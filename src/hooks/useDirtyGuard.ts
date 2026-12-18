import { useCallback, useEffect, useRef, useState } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { useDocumentStore } from '@/stores/documentStore';

type PendingAction = () => Promise<void> | void;

interface DirtyGuardState {
  dialogOpen: boolean;
  busy: boolean;
  runWithGuard: (action: PendingAction) => void;
  handleSaveAndContinue: (saveAction: () => Promise<boolean>) => Promise<void>;
  handleDiscard: () => Promise<void>;
  handleCancel: () => void;
}

/** 拦截未保存状态下的切文件、切工作区与桌面端关窗操作 */
export function useDirtyGuard(): DirtyGuardState {
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const allowCloseRef = useRef(false);

  const runWithGuard = useCallback((action: PendingAction) => {
    if (!useDocumentStore.getState().isDirty) {
      void action();
      return;
    }
    setPendingAction(() => action);
  }, []);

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
          if (!useDocumentStore.getState().isDirty) return;

          event.preventDefault();
          setPendingAction(() => async () => {
            allowCloseRef.current = true;
            await win.close();
          });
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
  }, []);

  return {
    dialogOpen: pendingAction !== null,
    busy,
    runWithGuard,
    handleSaveAndContinue,
    handleDiscard,
    handleCancel,
  };
}
