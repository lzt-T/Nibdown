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
    <div className="mx-auto min-h-full max-w-[820px]">
      <textarea
        className="min-h-[calc(var(--nb-viewport-height,100dvh)-130px)] w-full resize-none rounded-md border border-border bg-card px-[22px] py-5 font-mono text-sm leading-[1.72] text-foreground outline-none transition-[border-color] duration-150 placeholder:text-text-muted focus:border-accent-brand"
        value={value}
        readOnly={readOnly}
        placeholder={i18n.sourcePlaceholder}
        spellCheck={false}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
