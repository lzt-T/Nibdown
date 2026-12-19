import { create } from 'zustand';
import type {
  AppLocale,
  RecentItem,
  ResolvedTheme,
  ThemePreference,
} from '@/types/preferences';

const STORAGE_KEY = 'nibdown.preferences.v1';
const MAX_RECENT_ITEMS = 8;

interface PersistedPreferences {
  theme: ThemePreference;
  locale: AppLocale;
  autoSave: boolean;
  recentWorkspaces: RecentItem[];
  recentFiles: RecentItem[];
}

interface PreferencesState extends PersistedPreferences {
  resolvedTheme: ResolvedTheme;
  setTheme: (theme: ThemePreference) => void;
  setResolvedTheme: (resolved: ResolvedTheme) => void;
  setLocale: (locale: AppLocale) => void;
  setAutoSave: (autoSave: boolean) => void;
  recordRecentWorkspace: (path: string) => void;
  recordRecentFile: (path: string) => void;
  pruneRecentPaths: (existingPaths: Set<string>) => void;
}

function getBaseName(targetPath: string): string {
  return targetPath.split(/[\\/]/).filter(Boolean).pop() || targetPath;
}

function loadPersistedPreferences(): PersistedPreferences {
  const fallback: PersistedPreferences = {
    theme: 'system',
    locale: 'zh-CN',
    autoSave: true,
    recentWorkspaces: [],
    recentFiles: [],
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
      // 缺失或非布尔值时默认开启自动保存，兼容旧版偏好数据结构
      autoSave: typeof parsed.autoSave === 'boolean' ? parsed.autoSave : true,
      recentWorkspaces: Array.isArray(parsed.recentWorkspaces)
        ? parsed.recentWorkspaces
        : [],
      recentFiles: Array.isArray(parsed.recentFiles) ? parsed.recentFiles : [],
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

/** 全局主题、语言、自动保存偏好与最近打开记录 Store */
export const usePreferencesStore = create<PreferencesState>((set, get) => ({
  ...initial,
  resolvedTheme: resolveInitialTheme(initial.theme),

  setTheme(theme) {
    const resolvedTheme = resolveInitialTheme(theme);
    set({ theme, resolvedTheme });
    const state = get();
    persistPreferences({
      theme,
      locale: state.locale,
      autoSave: state.autoSave,
      recentWorkspaces: state.recentWorkspaces,
      recentFiles: state.recentFiles,
    });
  },

  setResolvedTheme(resolvedTheme) {
    set({ resolvedTheme });
  },

  setLocale(locale) {
    set({ locale });
    const state = get();
    persistPreferences({
      theme: state.theme,
      locale,
      autoSave: state.autoSave,
      recentWorkspaces: state.recentWorkspaces,
      recentFiles: state.recentFiles,
    });
  },

  setAutoSave(autoSave) {
    set({ autoSave });
    const state = get();
    persistPreferences({
      theme: state.theme,
      locale: state.locale,
      autoSave,
      recentWorkspaces: state.recentWorkspaces,
      recentFiles: state.recentFiles,
    });
  },

  recordRecentWorkspace(path) {
    const next = upsertRecentList(get().recentWorkspaces, path);
    set({ recentWorkspaces: next });
    const state = get();
    persistPreferences({
      theme: state.theme,
      locale: state.locale,
      autoSave: state.autoSave,
      recentWorkspaces: next,
      recentFiles: state.recentFiles,
    });
  },

  recordRecentFile(path) {
    const next = upsertRecentList(get().recentFiles, path);
    set({ recentFiles: next });
    const state = get();
    persistPreferences({
      theme: state.theme,
      locale: state.locale,
      autoSave: state.autoSave,
      recentWorkspaces: state.recentWorkspaces,
      recentFiles: next,
    });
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
    persistPreferences({
      theme: state.theme,
      locale: state.locale,
      autoSave: state.autoSave,
      recentWorkspaces,
      recentFiles,
    });
  },
}));
