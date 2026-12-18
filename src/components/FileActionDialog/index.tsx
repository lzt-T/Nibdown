import { useEffect, useState } from 'react';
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

/** 工作区文件/目录新建、重命名与删除确认弹窗 */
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
    if (modal.kind === 'rename') {
      setInputValue(modal.node.name);
    } else {
      setInputValue('');
    }
  }, [modal]);

  if (!modal) return null;

  if (modal.kind === 'delete') {
    return (
      <div
        className="nb-modal-backdrop"
        onClick={(event) => {
          if (event.target === event.currentTarget && !busy) onCancel();
        }}
      >
        <div className="nb-modal" role="dialog" aria-modal="true">
          <h2 className="nb-modal-title">{i18n.confirmDeleteTitle}</h2>
          <p className="nb-modal-desc">
            {formatMessage(i18n.confirmDeleteDesc, { name: modal.node.name })}
          </p>
          {errorText && <div className="nb-modal-error">{errorText}</div>}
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
              onClick={onConfirmDelete}
            >
              {i18n.delete}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const titleMap = {
    'create-file': i18n.createNoteTitle,
    'create-folder': i18n.createFolderTitle,
    rename: i18n.renameEntryTitle,
  } as const;

  return (
    <div
      className="nb-modal-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
    >
      <form
        className="nb-modal"
        role="dialog"
        aria-modal="true"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmitName(inputValue);
        }}
      >
        <h2 className="nb-modal-title">{titleMap[modal.kind]}</h2>
        <input
          type="text"
          className="nb-modal-input"
          autoFocus
          value={inputValue}
          placeholder={i18n.namePlaceholder}
          onChange={(event) => setInputValue(event.target.value)}
        />
        {errorText && <div className="nb-modal-error">{errorText}</div>}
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
            type="submit"
            className="nb-text-btn nb-primary-btn"
            disabled={busy}
          >
            {i18n.confirm}
          </button>
        </div>
      </form>
    </div>
  );
}
