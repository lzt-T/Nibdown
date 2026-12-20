import { useCallback, useEffect, useRef, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import { toast } from 'sonner';
import type { FileActionModalState } from '@/components/FileActionDialog';
import type { AutoSaveController } from '@/hooks/useAutoSave';
import type { RunWithGuardOptions } from '@/hooks/useDirtyGuard';
import type { I18nMessages } from '@/i18n/messages';
import { useI18n } from '@/i18n/useI18n';
import { useMobileExternalOpen } from '@/pages/editor-workspace/hooks/useMobileExternalOpen';
import { tauriStorageAdapter } from '@/services/storage/tauriStorageAdapter';
import {
  normalizeDocPathKey,
  selectActiveTab,
  useDocumentStore,
} from '@/stores/documentStore';
import { usePreferencesStore } from '@/stores/preferencesStore';
import { useWorkspaceStore } from '@/stores/workspaceStore';
import type { EditorMode } from '@/types/document';
import type { WorkspaceNode } from '@/types/workspace';

/** 将存储层错误码映射为当前语言的可恢复提示文案 */
export function translateStorageError(err: unknown, i18n: I18nMessages): string {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';
  const errorMap: Record<string, string> = {
    ALREADY_EXISTS: i18n.fileAlreadyExistsError,
    INVALID_PATH: i18n.invalidNameError,
    READ_ONLY: i18n.readOnlyError,
    IMAGE_TOO_LARGE: i18n.imageTooLargeError,
    UNSUPPORTED_IMAGE: i18n.unsupportedImageError,
    UNSUPPORTED_EXTERNAL_FILE: i18n.unsupportedExternalFileError,
    EXTERNAL_FILE_TOO_LARGE: i18n.externalFileTooLargeError,
    EXTERNAL_FILE_READ_FAILED: i18n.externalFileReadFailedError,
  };
  if (code && errorMap[code]) return errorMap[code];
  return err instanceof Error ? err.message : i18n.unknownError;
}

/** 外部双击或系统关联打开文档时后端派发的事件名 */
const OPEN_FILE_EVENT = 'nibdown://open-file';

function findFirstMarkdownPath(nodes: WorkspaceNode[]): string | null {
  for (const node of nodes) {
    if (!node.isDir) return node.path;
    const nested = findFirstMarkdownPath(node.children);
    if (nested) return nested;
  }
  return null;
}

interface WorkspaceActionsHooks {
  /** 切走当前激活标签前捕获其滚动位置 */
  captureActiveScroll?: () => void;
  /** 若 WYSIWYG 刚发生输入，等待其内部防抖输出落入 Store */
  waitPendingWysiwygInput?: () => Promise<void>;
}

/** 封装工作区初始化、多标签切换/关闭/会话恢复、文件读写与弹窗 CRUD 流程 */
export function useWorkspaceActions(
  runWithGuard: (
    action: () => Promise<void> | void,
    options?: RunWithGuardOptions,
  ) => void,
  autoSave: Pick<
    AutoSaveController,
    'saveNow' | 'flushTabAutoSave' | 'cancelPendingAutoSave'
  >,
  editorHooks?: WorkspaceActionsHooks,
) {
  const i18n = useI18n();
  const workspaceRoot = useWorkspaceStore((state) => state.workspaceRoot);
  const isMobile = useWorkspaceStore((state) => state.isMobile);
  const setEnvironment = useWorkspaceStore((state) => state.setEnvironment);
  const setWorkspace = useWorkspaceStore((state) => state.setWorkspace);
  const setFileTree = useWorkspaceStore((state) => state.setFileTree);

  const tabs = useDocumentStore((state) => state.tabs);
  const activeTabId = useDocumentStore((state) => state.activeTabId);
  const openDocument = useDocumentStore((state) => state.openDocument);
  const openUntitled = useDocumentStore((state) => state.openUntitled);
  const restoreLazyTabs = useDocumentStore((state) => state.restoreLazyTabs);
  const hydrateTab = useDocumentStore((state) => state.hydrateTab);
  const activateTab = useDocumentStore((state) => state.activateTab);
  const closeTabs = useDocumentStore((state) => state.closeTabs);
  const reorderTabs = useDocumentStore((state) => state.reorderTabs);
  const setEditorMode = useDocumentStore((state) => state.setEditorMode);
  const setSourceEntrySnapshot = useDocumentStore(
    (state) => state.setSourceEntrySnapshot,
  );
  const bumpSourceReturnKey = useDocumentStore(
    (state) => state.bumpSourceReturnKey,
  );
  const updatePathsOnRename = useDocumentStore(
    (state) => state.updatePathsOnRename,
  );
  const getTabIdsMatchingPath = useDocumentStore(
    (state) => state.getTabIdsMatchingPath,
  );
  const clearDocument = useDocumentStore((state) => state.clearDocument);

  const recordRecentWorkspace = usePreferencesStore(
    (state) => state.recordRecentWorkspace,
  );
  const recordRecentFile = usePreferencesStore(
    (state) => state.recordRecentFile,
  );
  const pruneRecentPaths = usePreferencesStore(
    (state) => state.pruneRecentPaths,
  );
  const getTabSession = usePreferencesStore((state) => state.getTabSession);
  const saveTabSession = usePreferencesStore((state) => state.saveTabSession);

  const [fileModal, setFileModal] = useState<FileActionModalState>(null);
  const [fileModalError, setFileModalError] = useState<string | null>(null);
  const [fileModalBusy, setFileModalBusy] = useState(false);

  const bootstrappedRef = useRef(false);
  const restoringSessionRef = useRef(false);
  const hydratingIdsRef = useRef<Set<string>>(new Set());
  const autoSaveRef = useRef(autoSave);
  autoSaveRef.current = autoSave;
  const editorHooksRef = useRef(editorHooks);
  editorHooksRef.current = editorHooks;

  const showNotice = useCallback((text: string, isError = false) => {
    if (isError) {
      toast.error(text);
    } else {
      toast(text);
    }
  }, []);

  const formatStorageError = useCallback(
    (err: unknown): string => translateStorageError(err, i18n),
    [i18n],
  );

  const refreshTree = useCallback(
    async (rootPath: string) => {
      const tree = await tauriStorageAdapter.listWorkspaceTree(rootPath);
      setFileTree(tree);
    },
    [setFileTree],
  );

  const persistCurrentTabSession = useCallback(
    (wsRoot: string | null) => {
      if (!bootstrappedRef.current || restoringSessionRef.current) return;
      const state = useDocumentStore.getState();
      const openPaths = state.tabs
        .map((tab) => tab.path)
        .filter((p): p is string => Boolean(p));
      const activeTab = selectActiveTab(state);
      saveTabSession(wsRoot, openPaths, activeTab?.path ?? null);
    },
    [saveTabSession],
  );

  /** 切走当前激活标签前捕获滚动位置、等待 WYSIWYG 微缓冲并在自动保存开启时后台静默 Flush */
  const prepareDepartingTab = useCallback(async () => {
    editorHooksRef.current?.captureActiveScroll?.();
    await editorHooksRef.current?.waitPendingWysiwygInput?.();

    const state = useDocumentStore.getState();
    const departing = selectActiveTab(state);
    if (
      departing &&
      departing.loaded &&
      departing.path !== null &&
      !departing.readOnly &&
      departing.isDirty &&
      departing.saveStatus !== 'error' &&
      usePreferencesStore.getState().autoSave
    ) {
      // 后台静默 Flush，不阻塞标签切换交互
      void autoSaveRef.current.flushTabAutoSave(departing.id);
    }
  }, []);

  /** 若目标标签尚未从磁盘读取内容，则按需懒加载水合 */
  const hydrateTabIfNeeded = useCallback(
    async (tabId: string) => {
      const tab = useDocumentStore.getState().tabs.find((item) => item.id === tabId);
      if (!tab || tab.loaded || !tab.path) return;
      if (hydratingIdsRef.current.has(tabId)) return;

      hydratingIdsRef.current.add(tabId);
      try {
        const payload = await tauriStorageAdapter.readDocument(tab.path);
        const stillExists = useDocumentStore
          .getState()
          .tabs.some((item) => item.id === tabId);
        if (!stillExists) return;
        hydrateTab(tabId, payload);
        recordRecentFile(payload.path);
      } catch (err) {
        const detail = formatStorageError(err);
        showNotice(`${i18n.tabLoadFailedError}: ${detail}`, true);
        closeTabs([tabId]);
        const fallbackActiveId = useDocumentStore.getState().activeTabId;
        if (fallbackActiveId && fallbackActiveId !== tabId) {
          hydratingIdsRef.current.delete(tabId);
          void hydrateTabIfNeeded(fallbackActiveId);
          return;
        }
      } finally {
        hydratingIdsRef.current.delete(tabId);
      }
    },
    [closeTabs, formatStorageError, hydrateTab, i18n.tabLoadFailedError, recordRecentFile, showNotice],
  );

  const switchToTab = useCallback(
    async (tabId: string) => {
      const state = useDocumentStore.getState();
      const target = state.tabs.find((item) => item.id === tabId);
      if (!target) return;
      if (state.activeTabId === tabId) {
        if (!target.loaded) await hydrateTabIfNeeded(tabId);
        return;
      }
      await prepareDepartingTab();
      activateTab(tabId);
      void hydrateTabIfNeeded(tabId);
    },
    [activateTab, hydrateTabIfNeeded, prepareDepartingTab],
  );

  const loadDocumentByPath = useCallback(
    async (targetPath: string) => {
      if (!targetPath) return;
      const targetKey = normalizeDocPathKey(targetPath);
      const existing = useDocumentStore
        .getState()
        .tabs.find((tab) => tab.path !== null && normalizeDocPathKey(tab.path) === targetKey);

      if (existing) {
        await switchToTab(existing.id);
        return;
      }

      try {
        const payload = await tauriStorageAdapter.readDocument(targetPath);
        await prepareDepartingTab();
        openDocument(payload, usePreferencesStore.getState().defaultEditorMode);
        recordRecentFile(payload.path);
      } catch (err) {
        showNotice(formatStorageError(err), true);
      }
    },
    [formatStorageError, openDocument, prepareDepartingTab, recordRecentFile, showNotice, switchToTab],
  );

  /** 按工作区恢复持久化会话（受 restoreLastSession 偏好控制，过滤已删除路径并懒加载激活标签） */
  const restoreSessionForWorkspace = useCallback(
    async (wsRoot: string | null, fallbackDocPath: string | null) => {
      restoringSessionRef.current = true;
      try {
        const prefs = usePreferencesStore.getState();
        if (prefs.restoreLastSession) {
          const session = getTabSession(wsRoot);
          if (session && session.openPaths.length > 0) {
            const existing = await tauriStorageAdapter.filterExistingPaths(
              session.openPaths,
            );
            const existingSet = new Set(
              existing.map((item) => normalizeDocPathKey(item)),
            );
            const validPaths = session.openPaths.filter((item) =>
              existingSet.has(normalizeDocPathKey(item)),
            );

            if (validPaths.length > 0) {
              const restoredActiveId = restoreLazyTabs(
                validPaths,
                session.activePath,
                prefs.defaultEditorMode,
              );
              if (restoredActiveId) {
                await hydrateTabIfNeeded(restoredActiveId);
              }
              return;
            }
          }
        }

        if (fallbackDocPath) {
          clearDocument();
          const payload = await tauriStorageAdapter.readDocument(fallbackDocPath);
          openDocument(payload, usePreferencesStore.getState().defaultEditorMode);
          recordRecentFile(payload.path);
        } else {
          clearDocument();
        }
      } finally {
        restoringSessionRef.current = false;
      }
    },
    [clearDocument, getTabSession, hydrateTabIfNeeded, openDocument, recordRecentFile, restoreLazyTabs],
  );

  const openWorkspaceFolder = useCallback(
    async (rootPath: string) => {
      try {
        const prevRoot = useWorkspaceStore.getState().workspaceRoot;
        persistCurrentTabSession(prevRoot);
        const tree = await tauriStorageAdapter.openWorkspace(rootPath);
        setWorkspace(rootPath, tree);
        recordRecentWorkspace(rootPath);
        const firstDoc = findFirstMarkdownPath(tree);
        await restoreSessionForWorkspace(rootPath, firstDoc);
        persistCurrentTabSession(rootPath);
      } catch (err) {
        showNotice(formatStorageError(err), true);
      }
    },
    [
      formatStorageError,
      persistCurrentTabSession,
      recordRecentWorkspace,
      restoreSessionForWorkspace,
      setWorkspace,
      showNotice,
    ],
  );

  const { consumeExternalFile } = useMobileExternalOpen({
    isMobile,
    isBootstrapped: () => bootstrappedRef.current,
    getWorkspaceRoot: () => useWorkspaceStore.getState().workspaceRoot,
    consumePendingExternalOpen: () =>
      tauriStorageAdapter.consumePendingExternalOpen(),
    refreshTree,
    prepareDepartingTab,
    switchToTab,
    openDocument: (payload) =>
      openDocument(payload, usePreferencesStore.getState().defaultEditorMode),
    recordRecentFile,
    formatStorageError,
    showNotice,
  });

  const bootstrapActionsRef = useRef({
    consumeExternalFile,
    formatStorageError,
    loadDocumentByPath,
    pruneRecentPaths,
    restoreSessionForWorkspace,
    setEnvironment,
    setWorkspace,
    showNotice,
  });
  bootstrapActionsRef.current = {
    consumeExternalFile,
    formatStorageError,
    loadDocumentByPath,
    pruneRecentPaths,
    restoreSessionForWorkspace,
    setEnvironment,
    setWorkspace,
    showNotice,
  };

  // 启动引导：严格仅在挂载时执行一次，避免依赖引用变化或切换语言导致标签反复重置
  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      const latest = bootstrapActionsRef.current;
      try {
        const env = await tauriStorageAdapter.getAppEnvironment();
        if (!active) return;
        latest.setEnvironment(env.isMobile);

        if (env.isMobile) {
          const mobileInit = await tauriStorageAdapter.initMobileWorkspace();
          if (!active) return;
          latest.setWorkspace(mobileInit.rootPath, mobileInit.tree);
          const initialDoc =
            mobileInit.defaultDocPath || findFirstMarkdownPath(mobileInit.tree);
          await latest.restoreSessionForWorkspace(mobileInit.rootPath, initialDoc);
          if (!active) return;
          await latest.consumeExternalFile();
          bootstrappedRef.current = true;
          return;
        }

        const prefs = usePreferencesStore.getState();
        const candidatePaths = Array.from(
          new Set([
            ...prefs.recentWorkspaces.map((item) => item.path),
            ...prefs.recentFiles.map((item) => item.path),
          ]),
        );
        if (candidatePaths.length > 0) {
          const existing = await tauriStorageAdapter.filterExistingPaths(
            candidatePaths,
          );
          if (active) latest.pruneRecentPaths(new Set(existing));
        }

        if (!active) return;
        await latest.restoreSessionForWorkspace(null, null);

        const pendingFile = await tauriStorageAdapter.takePendingOpenFile();
        if (active && pendingFile) {
          await latest.loadDocumentByPath(pendingFile);
        }
        bootstrappedRef.current = true;
      } catch (err) {
        bootstrappedRef.current = true;
        if (active) latest.showNotice(latest.formatStorageError(err), true);
      }
    };

    void bootstrap();
    return () => {
      active = false;
    };
  }, []);

  // 标签列表路径/顺序/激活路径变化时持久化当前工作区会话（不监听正文击键）
  const sessionSignature = tabs
    .map((tab) => tab.path ?? '')
    .filter(Boolean)
    .join('\0');
  const activeDiskPath =
    tabs.find((tab) => tab.id === activeTabId)?.path ?? null;

  useEffect(() => {
    persistCurrentTabSession(workspaceRoot);
  }, [activeDiskPath, persistCurrentTabSession, sessionSignature, workspaceRoot]);

  const handleExternalOpenFile = useCallback(
    (targetPath: string) => {
      if (!targetPath) return;
      void loadDocumentByPath(targetPath);
    },
    [loadDocumentByPath],
  );

  const externalOpenRef = useRef(handleExternalOpenFile);
  externalOpenRef.current = handleExternalOpenFile;

  // 监听桌面端单实例唤醒或系统文件关联事件，在当前窗口以标签页形式打开或激活
  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | null = null;

    const subscribe = async () => {
      try {
        const stop = await listen<string>(OPEN_FILE_EVENT, (event) => {
          externalOpenRef.current(event.payload);
        });
        if (disposed) {
          stop();
        } else {
          unlisten = stop;
        }
      } catch {
        // 非 Tauri 测试环境（如 jsdom）忽略事件监听注册异常
      }
    };

    void subscribe();
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  const closeTabsWithGuard = useCallback(
    (targetIds: string[]) => {
      if (targetIds.length === 0) return;
      runWithGuard(
        () => {
          autoSaveRef.current.cancelPendingAutoSave(targetIds);
          closeTabs(targetIds);
          const nextActiveId = useDocumentStore.getState().activeTabId;
          if (nextActiveId) {
            void hydrateTabIfNeeded(nextActiveId);
          }
        },
        { targetTabIds: targetIds },
      );
    },
    [closeTabs, hydrateTabIfNeeded, runWithGuard],
  );

  const closeTabWithGuard = useCallback(
    (tabId: string) => {
      closeTabsWithGuard([tabId]);
    },
    [closeTabsWithGuard],
  );

  const closeOtherTabsWithGuard = useCallback(
    (keepTabId: string) => {
      const targetIds = useDocumentStore
        .getState()
        .tabs.filter((tab) => tab.id !== keepTabId)
        .map((tab) => tab.id);
      closeTabsWithGuard(targetIds);
    },
    [closeTabsWithGuard],
  );

  const closeTabsToRightWithGuard = useCallback(
    (anchorTabId: string) => {
      const currentTabs = useDocumentStore.getState().tabs;
      const idx = currentTabs.findIndex((tab) => tab.id === anchorTabId);
      if (idx < 0) return;
      const targetIds = currentTabs.slice(idx + 1).map((tab) => tab.id);
      closeTabsWithGuard(targetIds);
    },
    [closeTabsWithGuard],
  );

  const closeAllTabsWithGuard = useCallback(() => {
    const targetIds = useDocumentStore.getState().tabs.map((tab) => tab.id);
    closeTabsWithGuard(targetIds);
  }, [closeTabsWithGuard]);

  const cycleTab = useCallback(
    (direction: 'next' | 'prev') => {
      const state = useDocumentStore.getState();
      if (state.tabs.length <= 1) return;
      const currentIndex = state.tabs.findIndex(
        (tab) => tab.id === state.activeTabId,
      );
      const safeIndex = currentIndex >= 0 ? currentIndex : 0;
      const offset = direction === 'next' ? 1 : -1;
      const nextIndex =
        (safeIndex + offset + state.tabs.length) % state.tabs.length;
      void switchToTab(state.tabs[nextIndex].id);
    },
    [switchToTab],
  );

  const jumpToTab = useCallback(
    (oneBasedIndex: number) => {
      const currentTabs = useDocumentStore.getState().tabs;
      if (currentTabs.length === 0) return;
      const targetIndex =
        oneBasedIndex === 9 ? currentTabs.length - 1 : oneBasedIndex - 1;
      const target = currentTabs[targetIndex];
      if (target) void switchToTab(target.id);
    },
    [switchToTab],
  );

  const handleSave = autoSave.saveNow;

  const handlePickFolder = useCallback(() => {
    runWithGuard(async () => {
      const folder = await tauriStorageAdapter.pickWorkspaceFolder();
      if (folder) await openWorkspaceFolder(folder);
    });
  }, [openWorkspaceFolder, runWithGuard]);

  const handlePickFile = useCallback(() => {
    void (async () => {
      const file = await tauriStorageAdapter.pickMarkdownFile();
      if (file) await loadDocumentByPath(file);
    })();
  }, [loadDocumentByPath]);

  const handleCreateNoteTrigger = useCallback(() => {
    if (workspaceRoot) {
      setFileModalError(null);
      setFileModal({ kind: 'create-file', parentDir: workspaceRoot });
      return;
    }
    void (async () => {
      await prepareDepartingTab();
      openUntitled(i18n.untitledName, usePreferencesStore.getState().defaultEditorMode);
    })();
  }, [i18n.untitledName, openUntitled, prepareDepartingTab, workspaceRoot]);

  const handleToggleMode = useCallback(
    async (targetMode: EditorMode) => {
      const activeTab = selectActiveTab(useDocumentStore.getState());
      if (!activeTab || targetMode === activeTab.editorMode) return;

      editorHooksRef.current?.captureActiveScroll?.();

      if (targetMode === 'source') {
        await new Promise((resolve) => window.setTimeout(resolve, 95));
        const latest = selectActiveTab(useDocumentStore.getState());
        if (!latest || latest.id !== activeTab.id) return;
        setSourceEntrySnapshot(latest.currentMarkdown, latest.id);
        setEditorMode('source', latest.id);
        return;
      }

      if (activeTab.currentMarkdown !== activeTab.sourceEntrySnapshot) {
        bumpSourceReturnKey(activeTab.id);
      }
      setEditorMode('wysiwyg', activeTab.id);
    },
    [bumpSourceReturnKey, setEditorMode, setSourceEntrySnapshot],
  );

  const handleImportNote = useCallback(() => {
    void (async () => {
      try {
        const imported = await tauriStorageAdapter.importExternalMarkdown();
        if (!imported) return;
        await prepareDepartingTab();
        openDocument(imported, usePreferencesStore.getState().defaultEditorMode);
        if (workspaceRoot) await refreshTree(workspaceRoot);
        showNotice(i18n.importedNotice);
      } catch (err) {
        showNotice(formatStorageError(err), true);
      }
    })();
  }, [
    formatStorageError,
    i18n.importedNotice,
    openDocument,
    prepareDepartingTab,
    refreshTree,
    showNotice,
    workspaceRoot,
  ]);

  const handleExportNote = useCallback(async () => {
    const activeTab = selectActiveTab(useDocumentStore.getState());
    if (!activeTab) return;
    try {
      const ok = await tauriStorageAdapter.exportMarkdownToSystem(
        activeTab.name,
        activeTab.currentMarkdown,
      );
      if (ok) showNotice(i18n.exportedNotice);
    } catch (err) {
      showNotice(formatStorageError(err), true);
    }
  }, [formatStorageError, i18n.exportedNotice, showNotice]);

  const openFileModal = useCallback((modal: FileActionModalState) => {
    setFileModalError(null);
    setFileModal(modal);
  }, []);

  const handleFileModalSubmit = useCallback(
    async (rawValue: string) => {
      if (!fileModal) return;
      const trimmed = rawValue.trim();
      if (!trimmed) {
        setFileModalError(i18n.invalidNameError);
        return;
      }
      setFileModalBusy(true);
      setFileModalError(null);
      try {
        if (fileModal.kind === 'create-file') {
          const createdPath = await tauriStorageAdapter.createFile(
            fileModal.parentDir,
            trimmed,
          );
          if (workspaceRoot) await refreshTree(workspaceRoot);
          setFileModal(null);
          await loadDocumentByPath(createdPath);
        } else if (fileModal.kind === 'create-folder') {
          await tauriStorageAdapter.createFolder(fileModal.parentDir, trimmed);
          if (workspaceRoot) await refreshTree(workspaceRoot);
          setFileModal(null);
        } else if (fileModal.kind === 'rename') {
          const targetPath = fileModal.node.path;
          const affectedIds = getTabIdsMatchingPath(targetPath);
          const hasDirtyAffected = useDocumentStore
            .getState()
            .tabs.some(
              (tab) =>
                affectedIds.includes(tab.id) &&
                (tab.isDirty || tab.saveStatus === 'saving'),
            );

          if (hasDirtyAffected) {
            setFileModal(null);
            // 重命名受影响的脏标签前经过守卫：自动保存开启时静默 Flush，否则弹窗确认
            runWithGuard(
              async () => {
                try {
                  const renamedPath = await tauriStorageAdapter.renameEntry(
                    targetPath,
                    trimmed,
                  );
                  if (workspaceRoot) await refreshTree(workspaceRoot);
                  updatePathsOnRename(targetPath, renamedPath);
                } catch (err) {
                  showNotice(formatStorageError(err), true);
                }
              },
              { targetTabIds: affectedIds },
            );
            return;
          }

          const renamedPath = await tauriStorageAdapter.renameEntry(
            targetPath,
            trimmed,
          );
          if (workspaceRoot) await refreshTree(workspaceRoot);
          if (affectedIds.length > 0) {
            updatePathsOnRename(targetPath, renamedPath);
          }
          setFileModal(null);
        }
      } catch (err) {
        setFileModalError(formatStorageError(err));
      } finally {
        setFileModalBusy(false);
      }
    },
    [
      fileModal,
      formatStorageError,
      getTabIdsMatchingPath,
      i18n.invalidNameError,
      loadDocumentByPath,
      refreshTree,
      runWithGuard,
      showNotice,
      updatePathsOnRename,
      workspaceRoot,
    ],
  );

  const handleConfirmDelete = useCallback(async () => {
    if (!fileModal || fileModal.kind !== 'delete') return;
    setFileModalBusy(true);
    setFileModalError(null);
    try {
      const target = fileModal.node.path;
      const affectedIds = getTabIdsMatchingPath(target);
      if (affectedIds.length > 0) {
        // 删除前取消受影响标签挂起的自动保存任务，避免与删除请求竞争回写
        autoSaveRef.current.cancelPendingAutoSave(affectedIds);
      }
      await tauriStorageAdapter.deleteEntry(target);
      if (affectedIds.length > 0) {
        closeTabs(affectedIds);
        const nextActiveId = useDocumentStore.getState().activeTabId;
        if (nextActiveId) {
          void hydrateTabIfNeeded(nextActiveId);
        }
      }
      if (workspaceRoot) await refreshTree(workspaceRoot);
      setFileModal(null);
    } catch (err) {
      setFileModalError(formatStorageError(err));
    } finally {
      setFileModalBusy(false);
    }
  }, [
    closeTabs,
    fileModal,
    formatStorageError,
    getTabIdsMatchingPath,
    hydrateTabIfNeeded,
    refreshTree,
    workspaceRoot,
  ]);

  return {
    fileModal,
    fileModalError,
    fileModalBusy,
    showNotice,
    formatStorageError,
    refreshTree,
    switchToTab,
    loadDocumentByPath,
    openWorkspaceFolder,
    closeTabWithGuard,
    closeOtherTabsWithGuard,
    closeTabsToRightWithGuard,
    closeAllTabsWithGuard,
    reorderTabs,
    cycleTab,
    jumpToTab,
    handleSave,
    handlePickFolder,
    handlePickFile,
    handleCreateNoteTrigger,
    handleToggleMode,
    handleImportNote,
    handleExportNote,
    openFileModal,
    closeFileModal: () => setFileModal(null),
    handleFileModalSubmit,
    handleConfirmDelete,
  };
}
