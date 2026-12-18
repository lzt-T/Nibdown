import { useCallback, useEffect, useRef, useState } from 'react';
import type { FileActionModalState } from '@/components/FileActionDialog';
import { useI18n } from '@/i18n/useI18n';
import { tauriStorageAdapter } from '@/services/storage/tauriStorageAdapter';
import { useDocumentStore } from '@/stores/documentStore';
import { usePreferencesStore } from '@/stores/preferencesStore';
import { useWorkspaceStore } from '@/stores/workspaceStore';
import type { EditorMode } from '@/types/document';
import type { WorkspaceNode } from '@/types/workspace';

function findFirstMarkdownPath(nodes: WorkspaceNode[]): string | null {
  for (const node of nodes) {
    if (!node.isDir) return node.path;
    const nested = findFirstMarkdownPath(node.children);
    if (nested) return nested;
  }
  return null;
}

/** 封装工作区初始化、文件读写、导入导出与弹窗 CRUD 流程 */
export function useWorkspaceActions(runWithGuard: (action: () => Promise<void> | void) => void) {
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
  const markSaved = useDocumentStore((state) => state.markSaved);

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
  const [notice, setNotice] = useState<{ text: string; isError: boolean } | null>(
    null,
  );
  const [fileModal, setFileModal] = useState<FileActionModalState>(null);
  const [fileModalError, setFileModalError] = useState<string | null>(null);
  const [fileModalBusy, setFileModalBusy] = useState(false);

  const sourceEntrySnapshotRef = useRef<string>('');
  const noticeTimerRef = useRef<number | null>(null);

  const showNotice = useCallback((text: string, isError = false) => {
    setNotice({ text, isError });
    if (noticeTimerRef.current) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice(null);
    }, 3200);
  }, []);

  const translateStorageError = useCallback(
    (err: unknown): string => {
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
    },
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
        showNotice(translateStorageError(err), true);
      }
    },
    [openDocument, recordRecentFile, setEditorMode, showNotice, translateStorageError],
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
        showNotice(translateStorageError(err), true);
      }
    },
    [
      clearDocument,
      loadDocumentByPath,
      recordRecentWorkspace,
      setWorkspace,
      showNotice,
      translateStorageError,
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
      } catch (err) {
        if (active) showNotice(translateStorageError(err), true);
      }
    };

    void bootstrap();
    return () => {
      active = false;
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
  }, [
    openDocument,
    pruneRecentPaths,
    setEnvironment,
    setWorkspace,
    showNotice,
    translateStorageError,
  ]);

  const handleSave = useCallback(async (): Promise<boolean> => {
    const currentState = useDocumentStore.getState();
    if (!currentState.activeDoc || currentState.activeDoc.readOnly) {
      return false;
    }
    if (currentState.editorMode === 'wysiwyg') {
      await new Promise((resolve) => window.setTimeout(resolve, 95));
    }

    const latest = useDocumentStore.getState();
    if (!latest.activeDoc) return false;

    try {
      if (!latest.activeDoc.path) {
        const picked = await tauriStorageAdapter.pickSaveMarkdownPath(
          latest.activeDoc.name,
        );
        if (!picked) return false;
        const savedDoc = await tauriStorageAdapter.saveDocumentAs(
          picked,
          latest.currentMarkdown,
        );
        markSaved(latest.currentMarkdown, {
          path: savedDoc.path,
          name: savedDoc.name,
          parentDir: savedDoc.parentDir,
          readOnly: savedDoc.readOnly,
        });
        recordRecentFile(savedDoc.path);
        const wsRoot = useWorkspaceStore.getState().workspaceRoot;
        if (wsRoot) await refreshTree(wsRoot);
        return true;
      }

      await tauriStorageAdapter.saveDocument(
        latest.activeDoc.path,
        latest.currentMarkdown,
      );
      markSaved(latest.currentMarkdown);
      return true;
    } catch (err) {
      showNotice(translateStorageError(err), true);
      return false;
    }
  }, [markSaved, recordRecentFile, refreshTree, showNotice, translateStorageError]);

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
        showNotice(translateStorageError(err), true);
      }
    });
  }, [
    i18n.importedNotice,
    openDocument,
    refreshTree,
    runWithGuard,
    setEditorMode,
    showNotice,
    translateStorageError,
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
      showNotice(translateStorageError(err), true);
    }
  }, [activeDoc, i18n.exportedNotice, showNotice, translateStorageError]);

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
          const renamedPath = await tauriStorageAdapter.renameEntry(
            fileModal.node.path,
            trimmed,
          );
          if (workspaceRoot) await refreshTree(workspaceRoot);
          if (activeDoc?.path === fileModal.node.path) {
            await loadDocumentByPath(renamedPath);
          }
          setFileModal(null);
        }
      } catch (err) {
        setFileModalError(translateStorageError(err));
      } finally {
        setFileModalBusy(false);
      }
    },
    [
      activeDoc?.path,
      fileModal,
      i18n.invalidNameError,
      loadDocumentByPath,
      refreshTree,
      runWithGuard,
      translateStorageError,
      workspaceRoot,
    ],
  );

  const handleConfirmDelete = useCallback(async () => {
    if (!fileModal || fileModal.kind !== 'delete') return;
    setFileModalBusy(true);
    setFileModalError(null);
    try {
      const target = fileModal.node.path;
      await tauriStorageAdapter.deleteEntry(target);
      if (
        activeDoc?.path &&
        (activeDoc.path === target ||
          activeDoc.path.startsWith(`${target}/`) ||
          activeDoc.path.startsWith(`${target}\\`))
      ) {
        clearDocument();
      }
      if (workspaceRoot) await refreshTree(workspaceRoot);
      setFileModal(null);
    } catch (err) {
      setFileModalError(translateStorageError(err));
    } finally {
      setFileModalBusy(false);
    }
  }, [
    activeDoc?.path,
    clearDocument,
    fileModal,
    refreshTree,
    translateStorageError,
    workspaceRoot,
  ]);

  return {
    sourceReturnKey,
    notice,
    fileModal,
    fileModalError,
    fileModalBusy,
    showNotice,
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
