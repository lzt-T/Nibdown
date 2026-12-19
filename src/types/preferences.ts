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
