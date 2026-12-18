import { useI18n } from '@/i18n/useI18n';

interface SourceEditorProps {
  value: string;
  readOnly: boolean;
  onChange: (nextValue: string) => void;
}

/** 轻量原始 Markdown 源码编辑视图 */
export function SourceEditor({ value, readOnly, onChange }: SourceEditorProps) {
  const i18n = useI18n();

  return (
    <div className="nb-editor-column">
      <textarea
        className="nb-source-textarea"
        value={value}
        readOnly={readOnly}
        placeholder={i18n.sourcePlaceholder}
        spellCheck={false}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
