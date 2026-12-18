/** 应用主题偏好 */
export type ThemePreference = 'light' | 'dark' | 'system';

/** 解析后的实际渲染主题 */
export type ResolvedTheme = 'light' | 'dark';

/** 界面语言标识 */
export type AppLocale = 'zh-CN' | 'en-US';

/** 最近打开记录条目 */
export interface RecentItem {
  path: string;
  name: string;
  openedAt: number;
}
