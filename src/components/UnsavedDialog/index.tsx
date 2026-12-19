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

interface UnsavedDialogProps {
  open: boolean;
  docName: string;
  busy?: boolean;
  onSaveAndContinue: () => void;
  onDiscard: () => void;
  onCancel: () => void;
}

/** 未保存更改确认弹窗（保存并继续 / 放弃更改 / 取消） */
export function UnsavedDialog({
  open,
  docName,
  busy = false,
  onSaveAndContinue,
  onDiscard,
  onCancel,
}: UnsavedDialogProps) {
  const i18n = useI18n();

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
            {formatMessage(i18n.unsavedDialogDesc, { name: docName })}
          </AlertDialogDescription>
        </AlertDialogHeader>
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
