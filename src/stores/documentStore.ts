import { create } from 'zustand';
import type {
  DocumentPayload,
  DocumentSaveStatus,
  DocumentTab,
  EditorMode,
  EditorScrollSnapshot,
} from '@/types/document';

interface ActiveDocumentMeta {
  path: string | null;
  name: string;
  parentDir: string;
  readOnly: boolean;
}

/** 异步保存完成写回时的标签、会话与路径一致性校验参数 */
export interface MarkSavedGuard {
  tabId?: string;
  expectedSessionKey?: number;
  expectedPath?: string | null;
}

interface DocumentState {
  tabs: DocumentTab[];
  activeTabId: string | null;
  /** 独立维护各标签的大纲高亮索引，避免滚动跨标题时克隆 tabs 触发整页重渲染 */
  activeHeadingByTabId: Record<string, number | null>;
  /** 将已读取的磁盘文档打开为永久标签；若路径已打开则直接激活并按需水合 */
  openDocument: (payload: DocumentPayload, initialMode?: EditorMode) => string;
  /** 新建未命名永久标签并激活 */
  openUntitled: (name: string, initialMode?: EditorMode) => string;
  /** 使用已校验存在的路径集合恢复懒加载占位标签列表 */
  restoreLazyTabs: (
    paths: string[],
    activePath: string | null,
    initialMode?: EditorMode,
  ) => string | null;
  /** 将懒加载占位标签水合为完整磁盘文档内容 */
  hydrateTab: (tabId: string, payload: DocumentPayload) => void;
  /** 激活指定标签 */
  activateTab: (tabId: string) => void;
  /** 关闭指定标签集合，若包含激活标签则优先回落到紧邻右侧、其次左侧 */
  closeTabs: (tabIds: string[]) => void;
  /** 拖拽调整标签顺序 */
  reorderTabs: (fromId: string, toId: string) => void;
  /** 更新指定标签（默认激活标签）的当前 Markdown 文本与脏状态 */
  updateContent: (nextPortableMarkdown: string, tabId?: string) => void;
  /** 设置指定标签（默认激活标签）的编辑模式 */
  setEditorMode: (mode: EditorMode, tabId?: string) => void;
  /** 切换指定标签（默认激活标签）的编辑模式 */
  toggleEditorMode: (tabId?: string) => void;
  /** 记录进入源码模式时的正文快照 */
  setSourceEntrySnapshot: (snapshot: string, tabId?: string) => void;
  /** 从源码模式携带变更返回 WYSIWYG 时递增重载键 */
  bumpSourceReturnKey: (tabId?: string) => void;
  /** 保存指定标签在某编辑模式下的滚动位置 */
  setTabScrollTop: (tabId: string, mode: EditorMode, scrollTop: number) => void;
  /** 保存指定标签在某编辑模式下的滚动锚点快照 */
  setTabScrollSnapshot: (
    tabId: string,
    mode: EditorMode,
    snapshot: EditorScrollSnapshot,
  ) => void;
  /** 更新指定标签当前高亮的大纲标题索引 */
  setTabActiveHeading: (tabId: string, headingIndex: number | null) => void;
  /** 更新指定标签（默认激活标签）的保存状态与错误信息 */
  setSaveStatus: (
    status: DocumentSaveStatus,
    error?: string | null,
    tabId?: string,
  ) => void;
  /** 异步写入成功后安全回写已保存快照（不覆盖写入期间用户输入的新文本） */
  markSaved: (
    savedContent: string,
    nextMeta?: Partial<ActiveDocumentMeta>,
    guard?: MarkSavedGuard,
  ) => void;
  /** 重命名文件或父目录后原位更新所有受影响标签的路径与名称 */
  updatePathsOnRename: (oldPath: string, newPath: string) => void;
  /** 返回精确匹配目标路径或位于该目录下的所有标签 ID */
  getTabIdsMatchingPath: (targetPath: string) => string[];
  /** 清空全部已打开标签并回到空态 */
  clearDocument: () => void;
}

let nextTabSequence = 1;

function createTabId(): string {
  const id = `tab-${nextTabSequence}`;
  nextTabSequence += 1;
  return id;
}

function isWindowsPlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /win/i.test(navigator.platform || navigator.userAgent);
}

/** 归一化文档路径键（统一斜杠、去尾斜杠；Windows 下转小写用于去重与前缀比对） */
export function normalizeDocPathKey(targetPath: string): string {
  const unified = targetPath.replace(/\\/g, '/').replace(/\/+$/, '');
  return isWindowsPlatform() ? unified.toLowerCase() : unified;
}

/** 从绝对路径解析展示文件名与父目录路径 */
export function splitPathMeta(targetPath: string): {
  name: string;
  parentDir: string;
} {
  const trimmed = targetPath.replace(/[\\/]+$/, '');
  const lastSep = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'));
  if (lastSep < 0) {
    return { name: trimmed || targetPath, parentDir: '' };
  }
  const parent = trimmed.slice(0, lastSep);
  return {
    name: trimmed.slice(lastSep + 1) || trimmed,
    parentDir: /^[a-zA-Z]:$/.test(parent) ? `${parent}${trimmed[lastSep]}` : parent,
  };
}

/** 判断标签路径是否等于目标路径或位于目标目录之下 */
function isSameOrChildPath(candidatePath: string, targetPath: string): boolean {
  const candidateKey = normalizeDocPathKey(candidatePath);
  const targetKey = normalizeDocPathKey(targetPath);
  if (!targetKey) return false;
  return candidateKey === targetKey || candidateKey.startsWith(`${targetKey}/`);
}

/** 重命名文件或父目录后生成新的完整路径（保留原分隔符风格） */
function rewritePathPrefix(
  candidatePath: string,
  oldPath: string,
  newPath: string,
): string | null {
  if (!isSameOrChildPath(candidatePath, oldPath)) return null;
  const candidateKey = normalizeDocPathKey(candidatePath);
  const oldKey = normalizeDocPathKey(oldPath);
  if (candidateKey === oldKey) return newPath;
  const cleanOld = oldPath.replace(/[\\/]+$/, '');
  const cleanNew = newPath.replace(/[\\/]+$/, '');
  const suffix = candidatePath.slice(cleanOld.length);
  return `${cleanNew}${suffix}`;
}

/** 从高亮索引映射中移除指定标签键；未命中任何键时保持原引用 */
function omitActiveHeadings(
  map: Record<string, number | null>,
  ids: Iterable<string>,
): Record<string, number | null> {
  let next: Record<string, number | null> | null = null;
  for (const id of ids) {
    if (Object.prototype.hasOwnProperty.call(map, id)) {
      if (!next) next = { ...map };
      delete next[id];
    }
  }
  return next ?? map;
}

/** 选择当前激活的标签对象（无激活文档时返回 null） */
export function selectActiveTab(
  state: Pick<DocumentState, 'tabs' | 'activeTabId'>,
): DocumentTab | null {
  if (!state.activeTabId) return null;
  return state.tabs.find((tab) => tab.id === state.activeTabId) ?? null;
}

/** 解析目标标签 ID（未传入时回退到当前激活标签 ID） */
function resolveTargetTabId(
  state: Pick<DocumentState, 'activeTabId'>,
  tabId?: string,
): string | null {
  return tabId ?? state.activeTabId;
}

function createLoadedTab(
  payload: DocumentPayload,
  initialMode: EditorMode = 'wysiwyg',
  id = createTabId(),
): DocumentTab {
  return {
    id,
    path: payload.path,
    name: payload.name,
    parentDir: payload.parentDir,
    readOnly: payload.readOnly,
    editorMode: initialMode,
    savedMarkdown: payload.content,
    currentMarkdown: payload.content,
    isDirty: false,
    saveStatus: 'idle',
    saveError: null,
    scrollTopWysiwyg: 0,
    scrollTopSource: 0,
    scrollAnchorWysiwyg: null,
    scrollAnchorSource: null,
    loaded: true,
    sessionKey: 1,
    sourceEntrySnapshot: payload.content,
    sourceReturnKey: 0,
  };
}

function createLazyTab(
  filePath: string,
  initialMode: EditorMode = 'wysiwyg',
): DocumentTab {
  const { name, parentDir } = splitPathMeta(filePath);
  return {
    id: createTabId(),
    path: filePath,
    name,
    parentDir,
    readOnly: false,
    editorMode: initialMode,
    savedMarkdown: '',
    currentMarkdown: '',
    isDirty: false,
    saveStatus: 'idle',
    saveError: null,
    scrollTopWysiwyg: 0,
    scrollTopSource: 0,
    scrollAnchorWysiwyg: null,
    scrollAnchorSource: null,
    loaded: false,
    sessionKey: 0,
    sourceEntrySnapshot: '',
    sourceReturnKey: 0,
  };
}

/** 多标签文档内容、编辑模式、滚动位置与脏状态 Store */
export const useDocumentStore = create<DocumentState>((set, get) => ({
  tabs: [],
  activeTabId: null,
  activeHeadingByTabId: {},

  openDocument(payload, initialMode = 'wysiwyg') {
    const targetKey = normalizeDocPathKey(payload.path);
    const existing = get().tabs.find(
      (tab) => tab.path !== null && normalizeDocPathKey(tab.path) === targetKey,
    );

    if (existing) {
      set((state) => {
        let reloaded = false;
        const nextTabs = state.tabs.map((tab) => {
          if (tab.id !== existing.id) return tab;
          // 已加载且存在未保存修改时保留内存草稿，仅激活该标签
          if (tab.loaded && tab.isDirty) return tab;
          if (
            tab.loaded &&
            tab.savedMarkdown === payload.content &&
            tab.readOnly === payload.readOnly &&
            tab.name === payload.name &&
            tab.parentDir === payload.parentDir
          ) {
            return tab;
          }
          reloaded = true;
          return {
            ...tab,
            path: payload.path,
            name: payload.name,
            parentDir: payload.parentDir,
            readOnly: payload.readOnly,
            savedMarkdown: payload.content,
            currentMarkdown: payload.content,
            isDirty: false,
            saveStatus: 'idle' as DocumentSaveStatus,
            saveError: null,
            loaded: true,
            sessionKey: tab.sessionKey + 1,
            sourceEntrySnapshot: payload.content,
          };
        });
        return {
          activeTabId: existing.id,
          tabs: nextTabs,
          ...(reloaded
            ? {
                activeHeadingByTabId: omitActiveHeadings(
                  state.activeHeadingByTabId,
                  [existing.id],
                ),
              }
            : {}),
        };
      });
      return existing.id;
    }

    const newTab = createLoadedTab(payload, initialMode);
    set((state) => ({
      tabs: [...state.tabs, newTab],
      activeTabId: newTab.id,
    }));
    return newTab.id;
  },

  openUntitled(name, initialMode = 'wysiwyg') {
    const newTab: DocumentTab = {
      id: createTabId(),
      path: null,
      name,
      parentDir: '',
      readOnly: false,
      editorMode: initialMode,
      savedMarkdown: '',
      currentMarkdown: '',
      isDirty: false,
      saveStatus: 'idle',
      saveError: null,
      scrollTopWysiwyg: 0,
      scrollTopSource: 0,
      scrollAnchorWysiwyg: null,
      scrollAnchorSource: null,
      loaded: true,
      sessionKey: 1,
      sourceEntrySnapshot: '',
      sourceReturnKey: 0,
    };
    set((state) => ({
      tabs: [...state.tabs, newTab],
      activeTabId: newTab.id,
    }));
    return newTab.id;
  },

  restoreLazyTabs(paths, activePath, initialMode = 'wysiwyg') {
    const seen = new Set<string>();
    const restored: DocumentTab[] = [];
    for (const rawPath of paths) {
      if (!rawPath) continue;
      const key = normalizeDocPathKey(rawPath);
      if (seen.has(key)) continue;
      seen.add(key);
      restored.push(createLazyTab(rawPath, initialMode));
    }
    if (restored.length === 0) {
      set({ tabs: [], activeTabId: null, activeHeadingByTabId: {} });
      return null;
    }
    const activeKey = activePath ? normalizeDocPathKey(activePath) : null;
    const matched = activeKey
      ? restored.find(
          (tab) => tab.path !== null && normalizeDocPathKey(tab.path) === activeKey,
        )
      : undefined;
    const nextActiveId = matched ? matched.id : restored[0].id;
    set({ tabs: restored, activeTabId: nextActiveId, activeHeadingByTabId: {} });
    return nextActiveId;
  },

  hydrateTab(tabId, payload) {
    set((state) => ({
      activeHeadingByTabId: omitActiveHeadings(state.activeHeadingByTabId, [
        tabId,
      ]),
      tabs: state.tabs.map((tab) => {
        if (tab.id !== tabId) return tab;
        return {
          ...tab,
          path: payload.path,
          name: payload.name,
          parentDir: payload.parentDir,
          readOnly: payload.readOnly,
          savedMarkdown: payload.content,
          currentMarkdown: payload.content,
          isDirty: false,
          saveStatus: 'idle',
          saveError: null,
          loaded: true,
          sessionKey: tab.sessionKey + 1,
          sourceEntrySnapshot: payload.content,
        };
      }),
    }));
  },

  activateTab(tabId) {
    const exists = get().tabs.some((tab) => tab.id === tabId);
    if (!exists || get().activeTabId === tabId) return;
    set({ activeTabId: tabId });
  },

  closeTabs(tabIds) {
    if (tabIds.length === 0) return;
    const closeSet = new Set(tabIds);
    set((state) => {
      const prevTabs = state.tabs;
      const nextTabs = prevTabs.filter((tab) => !closeSet.has(tab.id));
      if (nextTabs.length === prevTabs.length) return state;

      if (!state.activeTabId || !closeSet.has(state.activeTabId)) {
        return {
          tabs: nextTabs,
          activeHeadingByTabId: omitActiveHeadings(
            state.activeHeadingByTabId,
            closeSet,
          ),
        };
      }
      if (nextTabs.length === 0) {
        return { tabs: [], activeTabId: null, activeHeadingByTabId: {} };
      }

      const closedIndex = prevTabs.findIndex((tab) => tab.id === state.activeTabId);
      let nextActiveId: string | null = null;
      // 优先激活原位置紧邻右侧的未关闭标签，否则回落左侧最近标签
      for (let i = closedIndex + 1; i < prevTabs.length; i += 1) {
        if (!closeSet.has(prevTabs[i].id)) {
          nextActiveId = prevTabs[i].id;
          break;
        }
      }
      if (!nextActiveId) {
        for (let i = closedIndex - 1; i >= 0; i -= 1) {
          if (!closeSet.has(prevTabs[i].id)) {
            nextActiveId = prevTabs[i].id;
            break;
          }
        }
      }
      return {
        tabs: nextTabs,
        activeTabId: nextActiveId ?? nextTabs[0].id,
        activeHeadingByTabId: omitActiveHeadings(
          state.activeHeadingByTabId,
          closeSet,
        ),
      };
    });
  },

  reorderTabs(fromId, toId) {
    if (fromId === toId) return;
    set((state) => {
      const fromIndex = state.tabs.findIndex((tab) => tab.id === fromId);
      const toIndex = state.tabs.findIndex((tab) => tab.id === toId);
      if (fromIndex < 0 || toIndex < 0) return state;
      const nextTabs = [...state.tabs];
      const [moved] = nextTabs.splice(fromIndex, 1);
      nextTabs.splice(toIndex, 0, moved);
      return { tabs: nextTabs };
    });
  },

  updateContent(nextPortableMarkdown, tabId) {
    set((state) => {
      const targetId = resolveTargetTabId(state, tabId);
      if (!targetId) return state;
      const target = state.tabs.find((tab) => tab.id === targetId);
      if (!target || target.readOnly || !target.loaded) return state;

      const isDirty = nextPortableMarkdown !== target.savedMarkdown;
      // 用户在错误态或已保存态继续编辑时复位为 idle，允许后续防抖重新触发自动保存
      const shouldResetStatus =
        target.saveStatus === 'error' || (isDirty && target.saveStatus === 'saved');
      return {
        tabs: state.tabs.map((tab) =>
          tab.id === targetId
            ? {
                ...tab,
                currentMarkdown: nextPortableMarkdown,
                isDirty,
                saveStatus: shouldResetStatus ? 'idle' : tab.saveStatus,
                saveError: shouldResetStatus || !isDirty ? null : tab.saveError,
              }
            : tab,
        ),
      };
    });
  },

  setEditorMode(editorMode, tabId) {
    set((state) => {
      const targetId = resolveTargetTabId(state, tabId);
      if (!targetId) return state;
      return {
        tabs: state.tabs.map((tab) =>
          tab.id === targetId && tab.editorMode !== editorMode
            ? { ...tab, editorMode }
            : tab,
        ),
      };
    });
  },

  toggleEditorMode(tabId) {
    set((state) => {
      const targetId = resolveTargetTabId(state, tabId);
      if (!targetId) return state;
      return {
        tabs: state.tabs.map((tab) =>
          tab.id === targetId
            ? {
                ...tab,
                editorMode: tab.editorMode === 'wysiwyg' ? 'source' : 'wysiwyg',
              }
            : tab,
        ),
      };
    });
  },

  setSourceEntrySnapshot(snapshot, tabId) {
    set((state) => {
      const targetId = resolveTargetTabId(state, tabId);
      if (!targetId) return state;
      return {
        tabs: state.tabs.map((tab) =>
          tab.id === targetId ? { ...tab, sourceEntrySnapshot: snapshot } : tab,
        ),
      };
    });
  },

  bumpSourceReturnKey(tabId) {
    set((state) => {
      const targetId = resolveTargetTabId(state, tabId);
      if (!targetId) return state;
      return {
        tabs: state.tabs.map((tab) =>
          tab.id === targetId
            ? { ...tab, sourceReturnKey: tab.sourceReturnKey + 1 }
            : tab,
        ),
      };
    });
  },

  setTabScrollTop(tabId, mode, scrollTop) {
    const safeTop = Math.max(0, scrollTop);
    set((state) => {
      const key = mode === 'wysiwyg' ? 'scrollTopWysiwyg' : 'scrollTopSource';
      const anchorKey =
        mode === 'wysiwyg' ? 'scrollAnchorWysiwyg' : 'scrollAnchorSource';
      const target = state.tabs.find((tab) => tab.id === tabId);
      if (!target) return state;
      return {
        tabs: state.tabs.map((tab) =>
          tab.id === tabId
            ? { ...tab, [key]: safeTop, [anchorKey]: { scrollTop: safeTop } }
            : tab,
        ),
      };
    });
  },

  setTabScrollSnapshot(tabId, mode, snapshot) {
    const safeTop = Math.max(0, snapshot.scrollTop);
    const normalized: EditorScrollSnapshot = { ...snapshot, scrollTop: safeTop };
    set((state) => {
      const topKey = mode === 'wysiwyg' ? 'scrollTopWysiwyg' : 'scrollTopSource';
      const anchorKey =
        mode === 'wysiwyg' ? 'scrollAnchorWysiwyg' : 'scrollAnchorSource';
      const target = state.tabs.find((tab) => tab.id === tabId);
      if (!target) return state;
      return {
        tabs: state.tabs.map((tab) =>
          tab.id === tabId
            ? { ...tab, [topKey]: safeTop, [anchorKey]: normalized }
            : tab,
        ),
      };
    });
  },

  setTabActiveHeading(tabId, headingIndex) {
    set((state) => {
      const exists = state.tabs.some((tab) => tab.id === tabId);
      if (!exists) return state;
      const current = state.activeHeadingByTabId[tabId] ?? null;
      if (current === headingIndex) return state;
      return {
        activeHeadingByTabId: {
          ...state.activeHeadingByTabId,
          [tabId]: headingIndex,
        },
      };
    });
  },

  setSaveStatus(saveStatus, error = null, tabId) {
    set((state) => {
      const targetId = resolveTargetTabId(state, tabId);
      if (!targetId) return state;
      return {
        tabs: state.tabs.map((tab) =>
          tab.id === targetId ? { ...tab, saveStatus, saveError: error } : tab,
        ),
      };
    });
  },

  markSaved(savedContent, nextMeta, guard) {
    set((state) => {
      const targetId = resolveTargetTabId(state, guard?.tabId);
      if (!targetId) return state;
      const target = state.tabs.find((tab) => tab.id === targetId);
      if (!target) return state;
      if (
        guard?.expectedSessionKey !== undefined &&
        target.sessionKey !== guard.expectedSessionKey
      ) {
        return state;
      }
      if (
        guard?.expectedPath !== undefined &&
        (target.path ?? null) !== guard.expectedPath
      ) {
        return state;
      }
      // 保留 currentMarkdown 不变，防止异步落盘期间用户输入的新内容被旧快照覆盖
      const stillDirty = target.currentMarkdown !== savedContent;
      return {
        tabs: state.tabs.map((tab) =>
          tab.id === targetId
            ? {
                ...tab,
                ...(nextMeta ?? {}),
                savedMarkdown: savedContent,
                isDirty: stillDirty,
                saveStatus: stillDirty ? 'idle' : 'saved',
                saveError: null,
              }
            : tab,
        ),
      };
    });
  },

  updatePathsOnRename(oldPath, newPath) {
    set((state) => {
      let changed = false;
      const nextTabs = state.tabs.map((tab) => {
        if (!tab.path) return tab;
        const rewritten = rewritePathPrefix(tab.path, oldPath, newPath);
        if (!rewritten) return tab;
        changed = true;
        const { name, parentDir } = splitPathMeta(rewritten);
        return {
          ...tab,
          path: rewritten,
          name,
          parentDir,
        };
      });
      return changed ? { tabs: nextTabs } : state;
    });
  },

  getTabIdsMatchingPath(targetPath) {
    return get()
      .tabs.filter(
        (tab) => tab.path !== null && isSameOrChildPath(tab.path, targetPath),
      )
      .map((tab) => tab.id);
  },

  clearDocument() {
    set({ tabs: [], activeTabId: null, activeHeadingByTabId: {} });
  },
}));
