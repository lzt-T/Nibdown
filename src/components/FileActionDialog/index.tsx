import { useEffect, useState } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { formatMessage, useI18n } from '@/i18n/useI18n';
import type { WorkspaceNode } from '@/types/workspace';

export type FileActionModalState =
  | { kind: 'create-file'; parentDir: string }
  | { kind: 'create-folder'; parentDir: string }
  | { kind: 'rename'; node: WorkspaceNode }
  | { kind: 'delete'; node: WorkspaceNode }
  | null;

interface FileActionDialogProps {
  modal: FileActionModalState;
  errorText: string | null;
  busy?: boolean;
  onCancel: () => void;
  onSubmitName: (value: string) => void;
  onConfirmDelete: () => void;
}

/** 工作区文件/目录新建、重命名（Dialog）与删除确认（AlertDialog）弹窗 */
export function FileActionDialog({
  modal,
  errorText,
  busy = false,
  onCancel,
  onSubmitName,
  onConfirmDelete,
}: FileActionDialogProps) {
  const i18n = useI18n();
  const [inputValue, setInputValue] = useState('');

  useEffect(() => {
    if (!modal) {
      setInputValue('');
      return;
    }
    setInputValue(modal.kind === 'rename' ? modal.node.name : '');
  }, [modal]);

  const titleMap = {
    'create-file': i18n.createNoteTitle,
    'create-folder': i18n.createFolderTitle,
    rename: i18n.renameEntryTitle,
  } as const;

  const isDelete = modal?.kind === 'delete';
  const isFormOpen = modal !== null && modal.kind !== 'delete';

  return (
    <>
      <AlertDialog
        open={isDelete}
        onOpenChange={(open) => {
          if (!open && !busy) onCancel();
        }}
      >
        <AlertDialogContent
          onEscapeKeyDown={(event) => {
            if (busy) event.preventDefault();
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{i18n.confirmDeleteTitle}</AlertDialogTitle>
            <AlertDialogDescription>
              {isDelete
                ? formatMessage(i18n.confirmDeleteDesc, {
                    name: modal.node.name,
                  })
                : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {errorText && (
            <div className="text-[12.5px] text-destructive" role="alert">
              {errorText}
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>{i18n.cancel}</AlertDialogCancel>
            <AlertDialogAction
              className={buttonVariants({ variant: 'destructive' })}
              disabled={busy}
              onClick={(event) => {
                // 阻止 Radix 默认立即关闭，交由异步删除结果决定弹窗开关
                event.preventDefault();
                onConfirmDelete();
              }}
            >
              {i18n.delete}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog
        open={isFormOpen}
        onOpenChange={(open) => {
          if (!open && !busy) onCancel();
        }}
      >
        <DialogContent
          showCloseButton={!busy}
          closeLabel={i18n.cancel}
          onEscapeKeyDown={(event) => {
            if (busy) event.preventDefault();
          }}
          onInteractOutside={(event) => {
            if (busy) event.preventDefault();
          }}
        >
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              onSubmitName(inputValue);
            }}
          >
            <DialogHeader>
              <DialogTitle>
                {isFormOpen ? titleMap[modal.kind] : ''}
              </DialogTitle>
            </DialogHeader>
            <Input
              autoFocus
              value={inputValue}
              placeholder={i18n.namePlaceholder}
              disabled={busy}
              onChange={(event) => setInputValue(event.target.value)}
            />
            {errorText && (
              <div className="text-[12.5px] text-destructive" role="alert">
                {errorText}
              </div>
            )}
            <DialogFooter>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={onCancel}
              >
                {i18n.cancel}
              </Button>
              <Button type="submit" disabled={busy}>
                {i18n.confirm}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
