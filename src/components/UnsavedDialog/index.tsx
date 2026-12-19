import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { formatMessage, useI18n } from '@/i18n/useI18n';
import type { DirtyTabSummary } from '@/types/document';

interface UnsavedDialogProps {
  open: boolean;
  dirtyTabs: DirtyTabSummary[];
  busy?: boolean;
  onSaveAndContinue: () => void;
  onDiscard: () => void;
  onCancel: () => void;
}

/** 未保存更改确认弹窗（支持单文档与多文档批量保存 / 放弃 / 取消） */
export function UnsavedDialog({
  open,
  dirtyTabs,
  busy = false,
  onSaveAndContinue,
  onDiscard,
  onCancel,
}: UnsavedDialogProps) {
  const i18n = useI18n();
  const isSingle = dirtyTabs.length <= 1;
  const singleName = dirtyTabs[0]?.name || i18n.untitledName;

  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !busy) onCancel();
      }}
    >
      <AlertDialogContent
        onEscapeKeyDown={(event) => {
          if (busy) event.preventDefault();
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{i18n.unsavedDialogTitle}</AlertDialogTitle>
          <AlertDialogDescription>
            {isSingle
              ? formatMessage(i18n.unsavedDialogDesc, { name: singleName })
              : formatMessage(i18n.unsavedMultiDialogDesc, {
                  count: String(dirtyTabs.length),
                })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {!isSingle && (
          <ul className="m-0 max-h-36 list-none space-y-1 overflow-y-auto rounded-sm border border-border bg-surface/70 p-2">
            {dirtyTabs.map((item) => (
              <li
                key={item.id}
                className="flex items-center gap-2 truncate px-1.5 py-0.5 text-[12.5px] text-foreground"
              >
                <span
                  className="size-1.5 shrink-0 rounded-full bg-accent-brand"
                  aria-hidden="true"
                />
                <span className="truncate">{item.name}</span>
              </li>
            ))}
          </ul>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>{i18n.cancel}</AlertDialogCancel>
          <Button variant="destructive" disabled={busy} onClick={onDiscard}>
            {i18n.discardChanges}
          </Button>
          <Button disabled={busy} onClick={onSaveAndContinue}>
            {i18n.saveAndContinue}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
