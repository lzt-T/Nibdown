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
  if (!open) return null;

  return (
    <div
      className="nb-modal-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
    >
      <div className="nb-modal" role="dialog" aria-modal="true">
        <h2 className="nb-modal-title">{i18n.unsavedDialogTitle}</h2>
        <p className="nb-modal-desc">
          {formatMessage(i18n.unsavedDialogDesc, { name: docName })}
        </p>
        <div className="nb-modal-actions">
          <button
            type="button"
            className="nb-text-btn"
            disabled={busy}
            onClick={onCancel}
          >
            {i18n.cancel}
          </button>
          <button
            type="button"
            className="nb-text-btn nb-danger-btn"
            disabled={busy}
            onClick={onDiscard}
          >
            {i18n.discardChanges}
          </button>
          <button
            type="button"
            className="nb-text-btn nb-primary-btn"
            disabled={busy}
            onClick={onSaveAndContinue}
          >
            {i18n.saveAndContinue}
          </button>
        </div>
      </div>
    </div>
  );
}
