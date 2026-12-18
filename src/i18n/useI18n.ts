import { MESSAGES, type I18nMessages } from '@/i18n/messages';
import { usePreferencesStore } from '@/stores/preferencesStore';

/** 格式化带占位符的提示文案 */
export function formatMessage(
  template: string,
  params?: Record<string, string>,
): string {
  if (!params) return template;
  return Object.entries(params).reduce(
    (text, [key, value]) => text.replaceAll(`{${key}}`, value),
    template,
  );
}

/** 读取当前语言字典的便捷 Hook */
export function useI18n(): I18nMessages {
  const locale = usePreferencesStore((state) => state.locale);
  return MESSAGES[locale];
}
