import {
  SegmentedControl,
  SettingsRow,
} from '@/components/SettingsDialog/SettingsRow';
import { useI18n } from '@/i18n/useI18n';
import { usePreferencesStore } from '@/stores/preferencesStore';
import type { AppLocale, ThemePreference } from '@/types/preferences';

/** 通用设置栏目（外观主题与界面语言） */
export function GeneralSection() {
  const i18n = useI18n();
  const theme = usePreferencesStore((state) => state.theme);
  const locale = usePreferencesStore((state) => state.locale);
  const setTheme = usePreferencesStore((state) => state.setTheme);
  const setLocale = usePreferencesStore((state) => state.setLocale);

  const themeOptions: ReadonlyArray<{ value: ThemePreference; label: string }> = [
    { value: 'light', label: i18n.themeLightShort },
    { value: 'dark', label: i18n.themeDarkShort },
    { value: 'system', label: i18n.themeSystemShort },
  ];

  const localeOptions: ReadonlyArray<{ value: AppLocale; label: string }> = [
    { value: 'zh-CN', label: i18n.localeZhCN },
    { value: 'en-US', label: i18n.localeEnUS },
  ];

  return (
    <div className="flex flex-col divide-y divide-border">
      <SettingsRow label={i18n.themeMenu}>
        <SegmentedControl
          ariaLabel={i18n.themeMenu}
          value={theme}
          options={themeOptions}
          onChange={setTheme}
        />
      </SettingsRow>
      <SettingsRow label={i18n.languageMenu}>
        <SegmentedControl
          ariaLabel={i18n.languageMenu}
          value={locale}
          options={localeOptions}
          onChange={setLocale}
        />
      </SettingsRow>
    </div>
  );
}
