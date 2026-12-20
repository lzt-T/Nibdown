import {
  SegmentedControl,
  SettingsRow,
} from '@/components/SettingsDialog/SettingsRow';
import { Switch } from '@/components/ui/switch';
import { useI18n } from '@/i18n/useI18n';
import { usePreferencesStore } from '@/stores/preferencesStore';
import type { EditorMode } from '@/types/document';
import {
  EDITOR_FONT_SIZE_OPTIONS,
  type EditorFontSize,
  type EditorPageWidth,
} from '@/types/preferences';

interface EditorSectionProps {
  /** 移动端自动隐藏桌面端专属阅读行宽设置 */
  isMobile: boolean;
}

/** 编辑器设置栏目（字号、桌面阅读行宽、默认视图、源码换行与行号） */
export function EditorSection({ isMobile }: EditorSectionProps) {
  const i18n = useI18n();
  const editorFontSize = usePreferencesStore((state) => state.editorFontSize);
  const editorPageWidth = usePreferencesStore((state) => state.editorPageWidth);
  const defaultEditorMode = usePreferencesStore(
    (state) => state.defaultEditorMode,
  );
  const sourceLineWrap = usePreferencesStore((state) => state.sourceLineWrap);
  const sourceShowLineNumbers = usePreferencesStore(
    (state) => state.sourceShowLineNumbers,
  );
  const setEditorFontSize = usePreferencesStore(
    (state) => state.setEditorFontSize,
  );
  const setEditorPageWidth = usePreferencesStore(
    (state) => state.setEditorPageWidth,
  );
  const setDefaultEditorMode = usePreferencesStore(
    (state) => state.setDefaultEditorMode,
  );
  const setSourceLineWrap = usePreferencesStore(
    (state) => state.setSourceLineWrap,
  );
  const setSourceShowLineNumbers = usePreferencesStore(
    (state) => state.setSourceShowLineNumbers,
  );

  const fontSizeOptions: ReadonlyArray<{
    value: EditorFontSize;
    label: string;
  }> = EDITOR_FONT_SIZE_OPTIONS.map((size) => ({
    value: size,
    label: `${size}`,
  }));

  const pageWidthOptions: ReadonlyArray<{
    value: EditorPageWidth;
    label: string;
  }> = [
    { value: 'compact', label: i18n.settingsPageWidthCompact },
    { value: 'standard', label: i18n.settingsPageWidthStandard },
    { value: 'wide', label: i18n.settingsPageWidthWide },
    { value: 'full', label: i18n.settingsPageWidthFull },
  ];

  const modeOptions: ReadonlyArray<{ value: EditorMode; label: string }> = [
    { value: 'wysiwyg', label: i18n.modeWysiwyg },
    { value: 'source', label: i18n.modeSource },
  ];

  return (
    <div className="flex flex-col divide-y divide-border">
      <SettingsRow
        label={i18n.settingsFontSize}
        description={i18n.settingsFontSizeDesc}
        stacked={isMobile}
      >
        <SegmentedControl
          ariaLabel={i18n.settingsFontSize}
          value={editorFontSize}
          options={fontSizeOptions}
          fullWidth={isMobile}
          onChange={setEditorFontSize}
        />
      </SettingsRow>

      {!isMobile && (
        <SettingsRow label={i18n.settingsPageWidth}>
          <SegmentedControl
            ariaLabel={i18n.settingsPageWidth}
            value={editorPageWidth}
            options={pageWidthOptions}
            onChange={setEditorPageWidth}
          />
        </SettingsRow>
      )}

      <SettingsRow label={i18n.settingsDefaultMode}>
        <SegmentedControl
          ariaLabel={i18n.settingsDefaultMode}
          value={defaultEditorMode}
          options={modeOptions}
          onChange={setDefaultEditorMode}
        />
      </SettingsRow>

      <SettingsRow
        label={i18n.settingsSourceLineWrap}
        htmlFor="nb-setting-line-wrap"
      >
        <Switch
          id="nb-setting-line-wrap"
          checked={sourceLineWrap}
          onCheckedChange={setSourceLineWrap}
        />
      </SettingsRow>

      <SettingsRow
        label={i18n.settingsSourceLineNumbers}
        htmlFor="nb-setting-line-numbers"
      >
        <Switch
          id="nb-setting-line-numbers"
          checked={sourceShowLineNumbers}
          onCheckedChange={setSourceShowLineNumbers}
        />
      </SettingsRow>
    </div>
  );
}
