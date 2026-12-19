import { useCallback, useEffect, useRef, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import { toast } from 'sonner';
import type { FileActionModalState } from '@/components/FileActionDialog';
import type { AutoSaveController } from '@/hooks/useAutoSave';
import type { I18nMessages } from '@/i18n/messages';
import { useI18n } from '@/i18n/useI18n';
import { tauriStorageAdapter } from '@/services/storage/tauriStorageAdapter';
import { useDocumentStore } from '@/stores/documentStore';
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

/** 封装工作区初始化、文件读写、导入导出与弹窗 CRUD 流程 */
export function useWorkspaceActions(
  runWithGuard: (action: () => Promise<void> | void) => void,
  autoSave: Pick<AutoSaveController, 'saveNow' | 'cancelPendingAutoSave'>,
) {
  const i18n = useI18n();
  const workspaceRoot = useWorkspaceStore((state) => state.workspaceRoot);
  const setEnvironment = useWorkspaceStore((state) => state.setEnvironment);
  const setWorkspace = useWorkspaceStore((state) => state.setWorkspace);
  const setFileTree = useWorkspaceStore((state) => state.setFileTree);

  const activeDoc = useDocumentStore((state) => state.activeDoc);
  const editorMode = useDocumentStore((state) => state.editorMode);
  const openDocument = useDocumentStore((state) => state.openDocument);
  const openUntitled = useDocumentStore((state) => state.openUntitled);
  const setEditorMode = useDocumentStore((state) => state.setEditorMode);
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

  const [sourceReturnKey, setSourceReturnKey] = useState(0);
  const [fileModal, setFileModal] = useState<FileActionModalState>(null);
  const [fileModalError, setFileModalError] = useState<string | null>(null);
  const [fileModalBusy, setFileModalBusy] = useState(false);

  const sourceEntrySnapshotRef = useRef<string>('');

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

  const loadDocumentByPath = useCallback(
    async (targetPath: string) => {
      try {
        const payload = await tauriStorageAdapter.readDocument(targetPath);
        openDocument(payload);
        setEditorMode('wysiwyg');
        recordRecentFile(payload.path);
      } catch (err) {
        showNotice(formatStorageError(err), true);
      }
    },
    [openDocument, recordRecentFile, setEditorMode, showNotice, formatStorageError],
  );

  const openWorkspaceFolder = useCallback(
    async (rootPath: string) => {
      try {
        const tree = await tauriStorageAdapter.openWorkspace(rootPath);
        setWorkspace(rootPath, tree);
        recordRecentWorkspace(rootPath);
        const firstDoc = findFirstMarkdownPath(tree);
        if (firstDoc) {
          await loadDocumentByPath(firstDoc);
        } else {
          clearDocument();
        }
      } catch (err) {
        showNotice(formatStorageError(err), true);
      }
    },
    [
      clearDocument,
      loadDocumentByPath,
      recordRecentWorkspace,
      setWorkspace,
      showNotice,
      formatStorageError,
    ],
  );

  // 启动引导：区分移动端沙盒初始化与桌面端历史记录校验
  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      try {
        const env = await tauriStorageAdapter.getAppEnvironment();
        if (!active) return;
        setEnvironment(env.isMobile);

        if (env.isMobile) {
          const mobileInit = await tauriStorageAdapter.initMobileWorkspace();
          if (!active) return;
          setWorkspace(mobileInit.rootPath, mobileInit.tree);
          const initialDoc =
            mobileInit.defaultDocPath || findFirstMarkdownPath(mobileInit.tree);
          if (initialDoc) {
            const payload = await tauriStorageAdapter.readDocument(initialDoc);
            if (active) openDocument(payload);
          }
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
          if (active) pruneRecentPaths(new Set(existing));
        }

        const pendingFile = await tauriStorageAdapter.takePendingOpenFile();
        if (active && pendingFile) {
          await loadDocumentByPath(pendingFile);
        }
      } catch (err) {
        if (active) showNotice(formatStorageError(err), true);
      }
    };

    void bootstrap();
    return () => {
      active = false;
    };
  }, [
    loadDocumentByPath,
    openDocument,
    pruneRecentPaths,
    setEnvironment,
    setWorkspace,
    showNotice,
    formatStorageError,
  ]);

  const handleExternalOpenFile = useCallback(
    (targetPath: string) => {
      if (!targetPath) return;
      const current = useDocumentStore.getState();
      // 同一已打开且无未保存修改的文档无需重复重载
      if (current.activeDoc?.path === targetPath && !current.isDirty) {
        return;
      }
      runWithGuard(() => loadDocumentByPath(targetPath));
    },
    [loadDocumentByPath, runWithGuard],
  );

  // 监听桌面端单实例唤醒或系统文件关联事件，复用当前窗口切换文档
  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | null = null;

    const subscribe = async () => {
      try {
        const stop = await listen<string>(OPEN_FILE_EVENT, (event) => {
          handleExternalOpenFile(event.payload);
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
  }, [handleExternalOpenFile]);

  const handleSave = autoSave.saveNow;

  const handlePickFolder = useCallback(() => {
    runWithGuard(async () => {
      const folder = await tauriStorageAdapter.pickWorkspaceFolder();
      if (folder) await openWorkspaceFolder(folder);
    });
  }, [openWorkspaceFolder, runWithGuard]);

  const handlePickFile = useCallback(() => {
    runWithGuard(async () => {
      const file = await tauriStorageAdapter.pickMarkdownFile();
      if (file) await loadDocumentByPath(file);
    });
  }, [loadDocumentByPath, runWithGuard]);

  const handleCreateNoteTrigger = useCallback(() => {
    if (workspaceRoot) {
      setFileModalError(null);
      setFileModal({ kind: 'create-file', parentDir: workspaceRoot });
      return;
    }
    runWithGuard(() => {
      openUntitled(i18n.untitledName);
      setEditorMode('wysiwyg');
    });
  }, [i18n.untitledName, openUntitled, runWithGuard, setEditorMode, workspaceRoot]);

  const handleToggleMode = useCallback(
    async (targetMode: EditorMode) => {
      if (targetMode === editorMode) return;
      if (targetMode === 'source') {
        await new Promise((resolve) => window.setTimeout(resolve, 95));
        sourceEntrySnapshotRef.current =
          useDocumentStore.getState().currentMarkdown;
        setEditorMode('source');
        return;
      }

      if (
        useDocumentStore.getState().currentMarkdown !==
        sourceEntrySnapshotRef.current
      ) {
        setSourceReturnKey((prev) => prev + 1);
      }
      setEditorMode('wysiwyg');
    },
    [editorMode, setEditorMode],
  );

  const handleImportNote = useCallback(() => {
    runWithGuard(async () => {
      try {
        const imported = await tauriStorageAdapter.importExternalMarkdown();
        if (!imported) return;
        openDocument(imported);
        setEditorMode('wysiwyg');
        if (workspaceRoot) await refreshTree(workspaceRoot);
        showNotice(i18n.importedNotice);
      } catch (err) {
        showNotice(formatStorageError(err), true);
      }
    });
  }, [
    i18n.importedNotice,
    openDocument,
    refreshTree,
    runWithGuard,
    setEditorMode,
    showNotice,
    formatStorageError,
    workspaceRoot,
  ]);

  const handleExportNote = useCallback(async () => {
    if (!activeDoc) return;
    try {
      const ok = await tauriStorageAdapter.exportMarkdownToSystem(
        activeDoc.name,
        useDocumentStore.getState().currentMarkdown,
      );
      if (ok) showNotice(i18n.exportedNotice);
    } catch (err) {
      showNotice(formatStorageError(err), true);
    }
  }, [activeDoc, i18n.exportedNotice, showNotice, formatStorageError]);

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
          runWithGuard(() => loadDocumentByPath(createdPath));
        } else if (fileModal.kind === 'create-folder') {
          await tauriStorageAdapter.createFolder(fileModal.parentDir, trimmed);
          if (workspaceRoot) await refreshTree(workspaceRoot);
          setFileModal(null);
        } else if (fileModal.kind === 'rename') {
          const targetPath = fileModal.node.path;
          const isRenamingActiveDirty =
            activeDoc?.path === targetPath &&
            (useDocumentStore.getState().isDirty ||
              useDocumentStore.getState().saveStatus === 'saving');

          if (isRenamingActiveDirty) {
            setFileModal(null);
            // 重命名当前脏文档前先经过守卫：自动保存开启时静默 Flush，否则弹窗确认
            runWithGuard(async () => {
              try {
                const renamedPath = await tauriStorageAdapter.renameEntry(
                  targetPath,
                  trimmed,
                );
                if (workspaceRoot) await refreshTree(workspaceRoot);
                await loadDocumentByPath(renamedPath);
              } catch (err) {
                showNotice(formatStorageError(err), true);
              }
            });
            return;
          }

          const renamedPath = await tauriStorageAdapter.renameEntry(
            targetPath,
            trimmed,
          );
          if (workspaceRoot) await refreshTree(workspaceRoot);
          if (activeDoc?.path === targetPath) {
            await loadDocumentByPath(renamedPath);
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
      activeDoc?.path,
      fileModal,
      formatStorageError,
      i18n.invalidNameError,
      loadDocumentByPath,
      refreshTree,
      runWithGuard,
      showNotice,
      workspaceRoot,
    ],
  );

  const handleConfirmDelete = useCallback(async () => {
    if (!fileModal || fileModal.kind !== 'delete') return;
    setFileModalBusy(true);
    setFileModalError(null);
    try {
      const target = fileModal.node.path;
      const isDeletingActive =
        Boolean(activeDoc?.path) &&
        (activeDoc!.path === target ||
          activeDoc!.path!.startsWith(`${target}/`) ||
          activeDoc!.path!.startsWith(`${target}\\`));
      if (isDeletingActive) {
        // 删除前取消挂起的自动保存任务，避免与删除请求竞争回写
        autoSave.cancelPendingAutoSave();
      }
      await tauriStorageAdapter.deleteEntry(target);
      if (isDeletingActive) {
        clearDocument();
      }
      if (workspaceRoot) await refreshTree(workspaceRoot);
      setFileModal(null);
    } catch (err) {
      setFileModalError(formatStorageError(err));
    } finally {
      setFileModalBusy(false);
    }
  }, [
    activeDoc?.path,
    autoSave,
    clearDocument,
    fileModal,
    formatStorageError,
    refreshTree,
    workspaceRoot,
  ]);

  return {
    sourceReturnKey,
    fileModal,
    fileModalError,
    fileModalBusy,
    showNotice,
    formatStorageError,
    refreshTree,
    loadDocumentByPath,
    openWorkspaceFolder,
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
