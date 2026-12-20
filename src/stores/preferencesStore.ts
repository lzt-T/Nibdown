import { create } from 'zustand';
import { normalizeDocPathKey } from '@/stores/documentStore';
import type { EditorMode } from '@/types/document';
import {
  AUTO_SAVE_DELAY_OPTIONS,
  DEFAULT_AUTO_SAVE_DELAY_MS,
  DEFAULT_EDITOR_FONT_SIZE,
  DEFAULT_EDITOR_PAGE_WIDTH,
  EDITOR_FONT_SIZE_OPTIONS,
  EDITOR_PAGE_WIDTH_OPTIONS,
  type AppLocale,
  type AutoSaveDelayMs,
  type EditorFontSize,
  type EditorPageWidth,
  type PersistedTabSession,
  type RecentItem,
  type ResolvedTheme,
  type ThemePreference,
} from '@/types/preferences';

const STORAGE_KEY = 'nibdown.preferences.v1';
const MAX_RECENT_ITEMS = 8;
/** 无工作区文件夹（独立单文件上下文）的会话存储键 */
export const STANDALONE_TAB_SESSION_KEY = '__standalone__';
/** 最多保留的工作区标签会话数量（超出按 updatedAt LRU 淘汰） */
export const MAX_TAB_SESSIONS = 12;
/** 单个会话最多持久化的磁盘文档标签数 */
export const MAX_TABS_PER_SESSION = 30;

interface PersistedPreferences {
  theme: ThemePreference;
  locale: AppLocale;
  editorFontSize: EditorFontSize;
  editorPageWidth: EditorPageWidth;
  defaultEditorMode: EditorMode;
  sourceLineWrap: boolean;
  sourceShowLineNumbers: boolean;
  autoSave: boolean;
  autoSaveDelayMs: AutoSaveDelayMs;
  restoreLastSession: boolean;
  autoCheckUpdate: boolean;
  skippedUpdateVersion: string | null;
  recentWorkspaces: RecentItem[];
  recentFiles: RecentItem[];
  tabSessions: Record<string, PersistedTabSession>;
}

interface PreferencesState extends PersistedPreferences {
  resolvedTheme: ResolvedTheme;
  setTheme: (theme: ThemePreference) => void;
  setResolvedTheme: (resolved: ResolvedTheme) => void;
  setLocale: (locale: AppLocale) => void;
  setEditorFontSize: (editorFontSize: EditorFontSize) => void;
  setEditorPageWidth: (editorPageWidth: EditorPageWidth) => void;
  setDefaultEditorMode: (defaultEditorMode: EditorMode) => void;
  setSourceLineWrap: (sourceLineWrap: boolean) => void;
  setSourceShowLineNumbers: (sourceShowLineNumbers: boolean) => void;
  setAutoSave: (autoSave: boolean) => void;
  setAutoSaveDelayMs: (autoSaveDelayMs: AutoSaveDelayMs) => void;
  setRestoreLastSession: (restoreLastSession: boolean) => void;
  setAutoCheckUpdate: (autoCheckUpdate: boolean) => void;
  setSkippedUpdateVersion: (version: string | null) => void;
  recordRecentWorkspace: (path: string) => void;
  recordRecentFile: (path: string) => void;
  /** 清空最近打开的工作区与文件记录 */
  clearRecentHistory: () => void;
  pruneRecentPaths: (existingPaths: Set<string>) => void;
  /** 读取指定工作区（或独立上下文）的持久化标签会话 */
  getTabSession: (workspaceRoot: string | null) => PersistedTabSession | null;
  /** 保存指定工作区（或独立上下文）的已打开磁盘标签路径与激活项 */
  saveTabSession: (
    workspaceRoot: string | null,
    openPaths: string[],
    activePath: string | null,
  ) => void;
  /** 清除指定工作区（或独立上下文）的持久化标签会话 */
  clearTabSession: (workspaceRoot: string | null) => void;
}

function getBaseName(targetPath: string): string {
  return targetPath.split(/[\\/]/).filter(Boolean).pop() || targetPath;
}

function resolveTabSessionKey(workspaceRoot: string | null): string {
  if (!workspaceRoot || !workspaceRoot.trim()) return STANDALONE_TAB_SESSION_KEY;
  return normalizeDocPathKey(workspaceRoot);
}

function sanitizeTabSessions(
  raw: unknown,
): Record<string, PersistedTabSession> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, PersistedTabSession> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!key || !value || typeof value !== 'object' || Array.isArray(value)) {
      continue;
    }
    const candidate = value as Partial<PersistedTabSession>;
    const openPaths = Array.isArray(candidate.openPaths)
      ? candidate.openPaths
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          .slice(0, MAX_TABS_PER_SESSION)
      : [];
    const activePath =
      typeof candidate.activePath === 'string' && candidate.activePath.trim()
        ? candidate.activePath
        : null;
    const updatedAt =
      typeof candidate.updatedAt === 'number' && Number.isFinite(candidate.updatedAt)
        ? candidate.updatedAt
        : 0;
    if (openPaths.length === 0) continue;
    result[key] = { openPaths, activePath, updatedAt };
  }
  return pruneTabSessionsMap(result);
}

function pruneTabSessionsMap(
  sessions: Record<string, PersistedTabSession>,
): Record<string, PersistedTabSession> {
  const entries = Object.entries(sessions);
  if (entries.length <= MAX_TAB_SESSIONS) return sessions;
  entries.sort((a, b) => b[1].updatedAt - a[1].updatedAt);
  return Object.fromEntries(entries.slice(0, MAX_TAB_SESSIONS));
}

function loadPersistedPreferences(): PersistedPreferences {
  const fallback: PersistedPreferences = {
    theme: 'system',
    locale: 'zh-CN',
    editorFontSize: DEFAULT_EDITOR_FONT_SIZE,
    editorPageWidth: DEFAULT_EDITOR_PAGE_WIDTH,
    defaultEditorMode: 'wysiwyg',
    sourceLineWrap: true,
    sourceShowLineNumbers: false,
    autoSave: true,
    autoSaveDelayMs: DEFAULT_AUTO_SAVE_DELAY_MS,
    restoreLastSession: true,
    autoCheckUpdate: true,
    skippedUpdateVersion: null,
    recentWorkspaces: [],
    recentFiles: [],
    tabSessions: {},
  };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedPreferences>;
    return {
      theme:
        parsed.theme === 'light' ||
        parsed.theme === 'dark' ||
        parsed.theme === 'system'
          ? parsed.theme
          : 'system',
      locale:
        parsed.locale === 'zh-CN' || parsed.locale === 'en-US'
          ? parsed.locale
          : 'zh-CN',
      // 新增排版与编辑器字段通过白名单校验，兼容旧版与异常本地数据
      editorFontSize: EDITOR_FONT_SIZE_OPTIONS.includes(
        parsed.editorFontSize as EditorFontSize,
      )
        ? (parsed.editorFontSize as EditorFontSize)
        : DEFAULT_EDITOR_FONT_SIZE,
      editorPageWidth: EDITOR_PAGE_WIDTH_OPTIONS.includes(
        parsed.editorPageWidth as EditorPageWidth,
      )
        ? (parsed.editorPageWidth as EditorPageWidth)
        : DEFAULT_EDITOR_PAGE_WIDTH,
      defaultEditorMode:
        parsed.defaultEditorMode === 'wysiwyg' ||
        parsed.defaultEditorMode === 'source'
          ? parsed.defaultEditorMode
          : 'wysiwyg',
      sourceLineWrap:
        typeof parsed.sourceLineWrap === 'boolean'
          ? parsed.sourceLineWrap
          : true,
      sourceShowLineNumbers:
        typeof parsed.sourceShowLineNumbers === 'boolean'
          ? parsed.sourceShowLineNumbers
          : false,
      // 缺失或非布尔值时默认开启自动保存，兼容旧版偏好数据结构
      autoSave: typeof parsed.autoSave === 'boolean' ? parsed.autoSave : true,
      autoSaveDelayMs: AUTO_SAVE_DELAY_OPTIONS.includes(
        parsed.autoSaveDelayMs as AutoSaveDelayMs,
      )
        ? (parsed.autoSaveDelayMs as AutoSaveDelayMs)
        : DEFAULT_AUTO_SAVE_DELAY_MS,
      restoreLastSession:
        typeof parsed.restoreLastSession === 'boolean'
          ? parsed.restoreLastSession
          : true,
      // 缺失或非布尔值时默认开启自动检查更新，兼容旧版偏好数据结构
      autoCheckUpdate:
        typeof parsed.autoCheckUpdate === 'boolean'
          ? parsed.autoCheckUpdate
          : true,
      skippedUpdateVersion:
        typeof parsed.skippedUpdateVersion === 'string' &&
        parsed.skippedUpdateVersion.trim()
          ? parsed.skippedUpdateVersion.trim()
          : null,
      recentWorkspaces: Array.isArray(parsed.recentWorkspaces)
        ? parsed.recentWorkspaces
        : [],
      recentFiles: Array.isArray(parsed.recentFiles) ? parsed.recentFiles : [],
      // 缺失或格式异常时安全回退为空对象，兼容旧版偏好数据结构
      tabSessions: sanitizeTabSessions(parsed.tabSessions),
    };
  } catch {
    return fallback;
  }
}

function persistPreferences(data: PersistedPreferences): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // 忽略无痕模式等存储配额异常
  }
}

/** 从当前 Store 状态提取需要持久化的偏好快照 */
function toPersistedSnapshot(state: PreferencesState): PersistedPreferences {
  return {
    theme: state.theme,
    locale: state.locale,
    editorFontSize: state.editorFontSize,
    editorPageWidth: state.editorPageWidth,
    defaultEditorMode: state.defaultEditorMode,
    sourceLineWrap: state.sourceLineWrap,
    sourceShowLineNumbers: state.sourceShowLineNumbers,
    autoSave: state.autoSave,
    autoSaveDelayMs: state.autoSaveDelayMs,
    restoreLastSession: state.restoreLastSession,
    autoCheckUpdate: state.autoCheckUpdate,
    skippedUpdateVersion: state.skippedUpdateVersion,
    recentWorkspaces: state.recentWorkspaces,
    recentFiles: state.recentFiles,
    tabSessions: state.tabSessions,
  };
}

function resolveInitialTheme(pref: ThemePreference): ResolvedTheme {
  if (pref === 'light' || pref === 'dark') return pref;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  }
  return 'light';
}

function upsertRecentList(list: RecentItem[], targetPath: string): RecentItem[] {
  const entry: RecentItem = {
    path: targetPath,
    name: getBaseName(targetPath),
    openedAt: Date.now(),
  };
  return [entry, ...list.filter((item) => item.path !== targetPath)].slice(
    0,
    MAX_RECENT_ITEMS,
  );
}

const initial = loadPersistedPreferences();

/** 全局主题、语言、自动保存、更新偏好与最近打开记录 Store */
export const usePreferencesStore = create<PreferencesState>((set, get) => ({
  ...initial,
  resolvedTheme: resolveInitialTheme(initial.theme),

  setTheme(theme) {
    const resolvedTheme = resolveInitialTheme(theme);
    set({ theme, resolvedTheme });
    persistPreferences(toPersistedSnapshot(get()));
  },

  setResolvedTheme(resolvedTheme) {
    set({ resolvedTheme });
  },

  setLocale(locale) {
    set({ locale });
    persistPreferences(toPersistedSnapshot(get()));
  },

  setEditorFontSize(editorFontSize) {
    set({ editorFontSize });
    persistPreferences(toPersistedSnapshot(get()));
  },

  setEditorPageWidth(editorPageWidth) {
    set({ editorPageWidth });
    persistPreferences(toPersistedSnapshot(get()));
  },

  setDefaultEditorMode(defaultEditorMode) {
    set({ defaultEditorMode });
    persistPreferences(toPersistedSnapshot(get()));
  },

  setSourceLineWrap(sourceLineWrap) {
    set({ sourceLineWrap });
    persistPreferences(toPersistedSnapshot(get()));
  },

  setSourceShowLineNumbers(sourceShowLineNumbers) {
    set({ sourceShowLineNumbers });
    persistPreferences(toPersistedSnapshot(get()));
  },

  setAutoSave(autoSave) {
    set({ autoSave });
    persistPreferences(toPersistedSnapshot(get()));
  },

  setAutoSaveDelayMs(autoSaveDelayMs) {
    set({ autoSaveDelayMs });
    persistPreferences(toPersistedSnapshot(get()));
  },

  setRestoreLastSession(restoreLastSession) {
    set({ restoreLastSession });
    persistPreferences(toPersistedSnapshot(get()));
  },

  setAutoCheckUpdate(autoCheckUpdate) {
    set({ autoCheckUpdate });
    persistPreferences(toPersistedSnapshot(get()));
  },

  setSkippedUpdateVersion(skippedUpdateVersion) {
    const normalized =
      typeof skippedUpdateVersion === 'string' && skippedUpdateVersion.trim()
        ? skippedUpdateVersion.trim()
        : null;
    set({ skippedUpdateVersion: normalized });
    persistPreferences(toPersistedSnapshot(get()));
  },

  recordRecentWorkspace(path) {
    const next = upsertRecentList(get().recentWorkspaces, path);
    set({ recentWorkspaces: next });
    persistPreferences(toPersistedSnapshot(get()));
  },

  recordRecentFile(path) {
    const next = upsertRecentList(get().recentFiles, path);
    set({ recentFiles: next });
    persistPreferences(toPersistedSnapshot(get()));
  },

  clearRecentHistory() {
    set({ recentWorkspaces: [], recentFiles: [] });
    persistPreferences(toPersistedSnapshot(get()));
  },

  pruneRecentPaths(existingPaths) {
    const state = get();
    const recentWorkspaces = state.recentWorkspaces.filter((item) =>
      existingPaths.has(item.path),
    );
    const recentFiles = state.recentFiles.filter((item) =>
      existingPaths.has(item.path),
    );
    set({ recentWorkspaces, recentFiles });
    persistPreferences(toPersistedSnapshot(get()));
  },

  getTabSession(workspaceRoot) {
    const key = resolveTabSessionKey(workspaceRoot);
    return get().tabSessions[key] ?? null;
  },

  saveTabSession(workspaceRoot, openPaths, activePath) {
    const key = resolveTabSessionKey(workspaceRoot);
    const seen = new Set<string>();
    const deduped: string[] = [];
    for (const rawPath of openPaths) {
      if (!rawPath || !rawPath.trim()) continue;
      const pathKey = normalizeDocPathKey(rawPath);
      if (seen.has(pathKey)) continue;
      seen.add(pathKey);
      deduped.push(rawPath);
      if (deduped.length >= MAX_TABS_PER_SESSION) break;
    }

    const nextSessions = { ...get().tabSessions };
    if (deduped.length === 0) {
      delete nextSessions[key];
    } else {
      const normalizedActive =
        activePath &&
        deduped.some(
          (item) => normalizeDocPathKey(item) === normalizeDocPathKey(activePath),
        )
          ? activePath
          : deduped[0];
      nextSessions[key] = {
        openPaths: deduped,
        activePath: normalizedActive,
        updatedAt: Date.now(),
      };
    }

    set({ tabSessions: pruneTabSessionsMap(nextSessions) });
    persistPreferences(toPersistedSnapshot(get()));
  },

  clearTabSession(workspaceRoot) {
    const key = resolveTabSessionKey(workspaceRoot);
    if (!(key in get().tabSessions)) return;
    const nextSessions = { ...get().tabSessions };
    delete nextSessions[key];
    set({ tabSessions: nextSessions });
    persistPreferences(toPersistedSnapshot(get()));
  },
}));
