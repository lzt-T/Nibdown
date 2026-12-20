/** 应用主题偏好 */
export type ThemePreference = 'light' | 'dark' | 'system';

/** 解析后的实际渲染主题 */
export type ResolvedTheme = 'light' | 'dark';

/** 界面语言标识 */
export type AppLocale = 'zh-CN' | 'en-US';

/** 编辑器正文字号（像素） */
export type EditorFontSize = 14 | 15 | 16 | 18 | 20;

/** 桌面端正文阅读行宽预设 */
export type EditorPageWidth = 'compact' | 'standard' | 'wide' | 'full';

/** 自动保存防抖延迟预设（毫秒） */
export type AutoSaveDelayMs = 500 | 1000 | 3000;

/** 设置中心分类标识 */
export type SettingsCategory = 'general' | 'editor' | 'files' | 'about';

/** 可选编辑器正文字号列表 */
export const EDITOR_FONT_SIZE_OPTIONS: ReadonlyArray<EditorFontSize> = [
  14, 15, 16, 18, 20,
];

/** 可选桌面端阅读行宽预设列表 */
export const EDITOR_PAGE_WIDTH_OPTIONS: ReadonlyArray<EditorPageWidth> = [
  'compact',
  'standard',
  'wide',
  'full',
];

/** 可选自动保存防抖延迟列表（毫秒） */
export const AUTO_SAVE_DELAY_OPTIONS: ReadonlyArray<AutoSaveDelayMs> = [
  500, 1000, 3000,
];

/** 桌面端阅读行宽预设与 CSS 最大宽度映射 */
export const EDITOR_PAGE_WIDTH_MAP: Record<EditorPageWidth, string> = {
  compact: '720px',
  standard: '820px',
  wide: '960px',
  full: '100%',
};

/** 默认编辑器正文字号（像素） */
export const DEFAULT_EDITOR_FONT_SIZE: EditorFontSize = 16;

/** 默认桌面端阅读行宽预设 */
export const DEFAULT_EDITOR_PAGE_WIDTH: EditorPageWidth = 'standard';

/** 默认自动保存防抖延迟（毫秒） */
export const DEFAULT_AUTO_SAVE_DELAY_MS: AutoSaveDelayMs = 1000;

/** 根据正文字号计算源码视图等宽字号（默认 16px 对应 14px） */
export function resolveSourceFontSize(fontSize: EditorFontSize): number {
  return Math.max(12, fontSize - 2);
}

/** 最近打开记录条目 */
export interface RecentItem {
  path: string;
  name: string;
  openedAt: number;
}

/** 单个工作区上下文持久化的标签页会话 */
export interface PersistedTabSession {
  /** 按顺序排列的磁盘文档绝对路径（不包含未命名草稿） */
  openPaths: string[];
  /** 当前激活文档路径（须位于 openPaths 内，否则为空） */
  activePath: string | null;
  /** 最近更新时间（毫秒时间戳），用于 LRU 淘汰 */
  updatedAt: number;
}

/** 更新检查偏好字段（持久化在本地偏好中） */
export interface UpdatePreferences {
  autoCheckUpdate: boolean;
  skippedUpdateVersion: string | null;
}
