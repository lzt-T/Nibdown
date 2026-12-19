import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { BrandMark } from '@/components/BrandMark';
import { FileActionDialog } from '@/components/FileActionDialog';
import { MarkdownEditorPane } from '@/components/MarkdownEditorPane';
import { MobileDrawer } from '@/components/MobileDrawer';
import { SidebarTree } from '@/components/SidebarTree';
import { TopBar } from '@/components/TopBar';
import { UnsavedDialog } from '@/components/UnsavedDialog';
import { UpdateDialog } from '@/components/UpdateDialog';
import { Button } from '@/components/ui/button';
import { useAutoSave } from '@/hooks/useAutoSave';
import { useDirtyGuard } from '@/hooks/useDirtyGuard';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { useThemeSync } from '@/hooks/useThemeSync';
import { useViewportAvoidance } from '@/hooks/useViewportAvoidance';
import { MESSAGES } from '@/i18n/messages';
import { useI18n } from '@/i18n/useI18n';
import {
  translateStorageError,
  useWorkspaceActions,
} from '@/pages/editor-workspace/hooks/useWorkspaceActions';
import {
  extractMarkdownHeadings,
  type EditorNavigationHandle,
  type OutlineHeading,
} from '@/services/markdown/outline';
import { tauriStorageAdapter } from '@/services/storage/tauriStorageAdapter';
import { updaterService } from '@/services/updater/updaterService';
import { useDocumentStore } from '@/stores/documentStore';
import { usePreferencesStore } from '@/stores/preferencesStore';
import {
  STARTUP_UPDATE_CHECK_DELAY_MS,
  useUpdaterStore,
} from '@/stores/updaterStore';
import { useWorkspaceStore } from '@/stores/workspaceStore';
import { cn } from '@/lib/utils';
import type { SidebarTab } from '@/types/workspace';

/** 按需懒加载 CodeMirror 6 源码编辑器，避免增加首屏同步包体积 */
const SourceEditor = lazy(() =>
  import('@/components/SourceEditor').then((module) => ({
    default: module.SourceEditor,
  })),
);

/** 计算当前文档在顶栏展示的轻量父目录路径副标 */
function getDocParentLabel(
  parentDir: string | undefined,
  workspaceRoot: string | null,
): string | null {
  if (!parentDir) return null;
  const normParent = parentDir.replace(/[\\/]+$/, '');
  if (workspaceRoot) {
    const normRoot = workspaceRoot.replace(/[\\/]+$/, '');
    if (normParent === normRoot) {
      const rootName = normRoot.split(/[\\/]/).filter(Boolean).pop();
      return rootName ? `${rootName} /` : null;
    }
    if (
      normParent.startsWith(`${normRoot}/`) ||
      normParent.startsWith(`${normRoot}\\`)
    ) {
      return `${normParent.slice(normRoot.length + 1).replace(/\\/g, '/')} /`;
    }
  }
  const folder = normParent.split(/[\\/]/).filter(Boolean).pop();
  return folder ? `${folder} /` : null;
}

/** 晴空釉瓷工作区与编辑器主页面（桌面端托盘+浮页，移动端满幅铺开） */
export function EditorWorkspacePage() {
  const i18n = useI18n();
  const isMobile = useWorkspaceStore((state) => state.isMobile);
  const workspaceRoot = useWorkspaceStore((state) => state.workspaceRoot);
  const fileTree = useWorkspaceStore((state) => state.fileTree);
  const sidebarOpen = useWorkspaceStore((state) => state.sidebarOpen);
  const sidebarTab = useWorkspaceStore((state) => state.sidebarTab);
  const mobileDrawerOpen = useWorkspaceStore(
    (state) => state.mobileDrawerOpen,
  );
  const toggleSidebar = useWorkspaceStore((state) => state.toggleSidebar);
  const setSidebarTab = useWorkspaceStore((state) => state.setSidebarTab);
  const toggleOutlinePanel = useWorkspaceStore(
    (state) => state.toggleOutlinePanel,
  );
  const setMobileDrawerOpen = useWorkspaceStore(
    (state) => state.setMobileDrawerOpen,
  );

  const activeDoc = useDocumentStore((state) => state.activeDoc);
  const editorMode = useDocumentStore((state) => state.editorMode);
  const currentMarkdown = useDocumentStore((state) => state.currentMarkdown);
  const isDirty = useDocumentStore((state) => state.isDirty);
  const saveStatus = useDocumentStore((state) => state.saveStatus);
  const saveError = useDocumentStore((state) => state.saveError);
  const docSessionKey = useDocumentStore((state) => state.docSessionKey);
  const updateContent = useDocumentStore((state) => state.updateContent);

  const theme = usePreferencesStore((state) => state.theme);
  const resolvedTheme = usePreferencesStore((state) => state.resolvedTheme);
  const locale = usePreferencesStore((state) => state.locale);
  const autoSave = usePreferencesStore((state) => state.autoSave);
  const autoCheckUpdate = usePreferencesStore((state) => state.autoCheckUpdate);
  const recentWorkspaces = usePreferencesStore(
    (state) => state.recentWorkspaces,
  );
  const recentFiles = usePreferencesStore((state) => state.recentFiles);
  const setTheme = usePreferencesStore((state) => state.setTheme);
  const setLocale = usePreferencesStore((state) => state.setLocale);
  const setAutoSave = usePreferencesStore((state) => state.setAutoSave);
  const setAutoCheckUpdate = usePreferencesStore(
    (state) => state.setAutoCheckUpdate,
  );
  const recordRecentFile = usePreferencesStore(
    (state) => state.recordRecentFile,
  );
  const setFileTree = useWorkspaceStore((state) => state.setFileTree);

  const updateCurrentVersion = useUpdaterStore((state) => state.currentVersion);
  const updateStatus = useUpdaterStore((state) => state.status);
  const updateInfo = useUpdaterStore((state) => state.updateInfo);
  const updateProgress = useUpdaterStore((state) => state.progress);
  const updateErrorCode = useUpdaterStore((state) => state.errorCode);
  const updateErrorMessage = useUpdaterStore((state) => state.errorMessage);
  const updateDialogOpen = useUpdaterStore((state) => state.dialogOpen);
  const hasUnreadUpdate = useUpdaterStore((state) => state.hasUnreadUpdate);
  const setUpdateDialogOpen = useUpdaterStore((state) => state.setDialogOpen);
  const checkForUpdate = useUpdaterStore((state) => state.checkForUpdate);
  const startUpdateDownload = useUpdaterStore((state) => state.startDownload);
  const cancelUpdateDownload = useUpdaterStore((state) => state.cancelDownload);
  const skipCurrentVersion = useUpdaterStore(
    (state) => state.skipCurrentVersion,
  );
  const openPermissionSettings = useUpdaterStore(
    (state) => state.openPermissionSettings,
  );
  const openReleasesFallback = useUpdaterStore(
    (state) => state.openReleasesFallback,
  );
  const requestUpdateInstall = useUpdaterStore((state) => state.requestInstall);

  const translateError = useCallback(
    (err: unknown) => translateStorageError(err, i18n),
    [i18n],
  );
  const showErrorNotice = useCallback((message: string) => {
    toast.error(message);
  }, []);

  useThemeSync();
  useViewportAvoidance(isMobile);

  const autoSaveController = useAutoSave({
    saveUntitledAs: async (suggestedName, content, onBeforeWrite) => {
      const picked = await tauriStorageAdapter.pickSaveMarkdownPath(
        suggestedName,
      );
      if (!picked) return null;
      onBeforeWrite();
      return tauriStorageAdapter.saveDocumentAs(picked, content);
    },
    onSavedAs: async (savedDoc) => {
      recordRecentFile(savedDoc.path);
      const wsRoot = useWorkspaceStore.getState().workspaceRoot;
      if (wsRoot) {
        try {
          const tree = await tauriStorageAdapter.listWorkspaceTree(wsRoot);
          setFileTree(tree);
        } catch (err) {
          toast.error(translateError(err));
        }
      }
    },
    translateError,
    onErrorNotice: showErrorNotice,
  });

  const dirtyGuard = useDirtyGuard({
    flushIfAutoSave: autoSaveController.flushAutoSave,
  });
  const actions = useWorkspaceActions(
    dirtyGuard.runWithGuard,
    autoSaveController,
  );

  const [activeHeadingIndex, setActiveHeadingIndex] = useState<number | null>(
    null,
  );
  const wysiwygNavRef = useRef<EditorNavigationHandle | null>(null);
  const sourceNavRef = useRef<EditorNavigationHandle | null>(null);

  const headings = useMemo(
    () => (activeDoc ? extractMarkdownHeadings(currentMarkdown) : []),
    [activeDoc, currentMarkdown],
  );
  const effectiveSidebarTab: SidebarTab = activeDoc ? sidebarTab : 'files';
  const resolvedActiveHeadingIndex =
    activeHeadingIndex !== null &&
    activeHeadingIndex >= 0 &&
    activeHeadingIndex < headings.length
      ? activeHeadingIndex
      : headings.length > 0
        ? 0
        : null;

  useEffect(() => {
    if (!activeDoc && sidebarTab === 'outline') {
      setSidebarTab('files');
    }
  }, [activeDoc, sidebarTab, setSidebarTab]);

  useEffect(() => {
    setActiveHeadingIndex(null);
  }, [docSessionKey]);

  useEffect(() => {
    let active = true;
    let unlistenProgress: (() => void) | undefined;

    void useUpdaterStore.getState().loadCurrentVersion();
    void updaterService
      .onProgress((payload) => {
        if (!active) return;
        useUpdaterStore.getState().setProgress(payload);
      })
      .then((dispose) => {
        if (active) {
          unlistenProgress = dispose;
        } else {
          dispose();
        }
      });

    const timer = window.setTimeout(() => {
      if (!active || !usePreferencesStore.getState().autoCheckUpdate) return;
      void useUpdaterStore
        .getState()
        .checkForUpdate({ silent: true })
        .then((result) => {
          if (!active || !result?.available || !result.version) return;
          const skipped = usePreferencesStore.getState().skippedUpdateVersion;
          if (skipped === result.version) return;
          const dict = MESSAGES[usePreferencesStore.getState().locale];
          toast(dict.updateAvailableToast.replace('{version}', result.version), {
            action: {
              label: dict.viewUpdate,
              onClick: () => {
                useUpdaterStore.getState().setDialogOpen(true);
              },
            },
          });
        });
    }, STARTUP_UPDATE_CHECK_DELAY_MS);

    return () => {
      active = false;
      window.clearTimeout(timer);
      unlistenProgress?.();
    };
  }, []);

  const handleSelectHeading = (heading: OutlineHeading) => {
    setActiveHeadingIndex(heading.index);
    const navHandle =
      editorMode === 'wysiwyg' ? wysiwygNavRef.current : sourceNavRef.current;
    navHandle?.scrollToHeading(heading);
  };

  useKeyboardShortcuts({
    onSave: () => {
      void actions.handleSave();
    },
    onOpenFile: () => {
      if (!isMobile) actions.handlePickFile();
    },
    onToggleOutline: () => {
      if (!isMobile && activeDoc) toggleOutlinePanel();
    },
  });

  const editorSessionKey = `${docSessionKey}-${actions.sourceReturnKey}`;
  const docParentLabel = getDocParentLabel(activeDoc?.parentDir, workspaceRoot);

  const topBarNode = (
    <TopBar
      isMobile={isMobile}
      docName={activeDoc?.name ?? null}
      hasDocPath={Boolean(activeDoc?.path)}
      docParentLabel={docParentLabel}
      isDirty={isDirty}
      readOnly={activeDoc?.readOnly ?? false}
      autoSave={autoSave}
      saveStatus={saveStatus}
      saveError={saveError}
      editorMode={editorMode}
      theme={theme}
      locale={locale}
      onToggleNavigation={() => {
        if (isMobile) {
          setMobileDrawerOpen(!mobileDrawerOpen);
        } else {
          toggleSidebar();
        }
      }}
      onOpenFolder={actions.handlePickFolder}
      onOpenFile={actions.handlePickFile}
      onCreateNote={actions.handleCreateNoteTrigger}
      onImportNote={actions.handleImportNote}
      onExportNote={() => {
        void actions.handleExportNote();
      }}
      onToggleMode={(mode) => {
        void actions.handleToggleMode(mode);
      }}
      onSave={() => {
        void actions.handleSave();
      }}
      onToggleAutoSave={setAutoSave}
      onSelectTheme={setTheme}
      onSelectLocale={setLocale}
      currentVersion={updateCurrentVersion}
      autoCheckUpdate={autoCheckUpdate}
      hasUnreadUpdate={hasUnreadUpdate}
      onCheckForUpdate={() => {
        void checkForUpdate({ silent: false });
      }}
      onToggleAutoCheckUpdate={setAutoCheckUpdate}
    />
  );

  const editorMainNode = (
    <main
      className={cn(
        'flex min-h-0 min-w-0 flex-1 flex-col bg-sheet',
        isMobile && 'pb-[env(safe-area-inset-bottom,0px)]',
      )}
    >
      {activeDoc ? (
        editorMode === 'wysiwyg' ? (
          <MarkdownEditorPane
            ref={wysiwygNavRef}
            editorKey={editorSessionKey}
            docPath={activeDoc.path}
            docDir={activeDoc.parentDir}
            portableMarkdown={currentMarkdown}
            readOnly={activeDoc.readOnly}
            theme={resolvedTheme}
            locale={locale}
            isMobile={isMobile}
            headingsCount={headings.length}
            onChangePortable={updateContent}
            onErrorNotice={(msg) => actions.showNotice(msg, true)}
            onActiveHeadingChange={setActiveHeadingIndex}
          />
        ) : (
          <div className="min-h-0 flex-1 overflow-hidden">
            <Suspense fallback={null}>
              <SourceEditor
                ref={sourceNavRef}
                key={docSessionKey}
                value={currentMarkdown}
                readOnly={activeDoc.readOnly}
                theme={resolvedTheme}
                isMobile={isMobile}
                headings={headings}
                onChange={updateContent}
                onActiveHeadingChange={setActiveHeadingIndex}
              />
            </Suspense>
          </div>
        )
      ) : (
        <section className="flex h-full flex-col items-center justify-center gap-3 px-6 py-8 text-center">
          <BrandMark className="mb-1 size-11 shrink-0 drop-shadow-xs" />
          <h1 className="m-0 text-xl font-semibold tracking-tight text-foreground">
            {i18n.emptyDocumentTitle}
          </h1>
          <p className="m-0 max-w-[400px] text-sm leading-relaxed text-muted-foreground">
            {workspaceRoot
              ? i18n.emptyDocumentDesc
              : i18n.emptyWorkspaceDesc}
          </p>
          <div className="mt-2 flex flex-wrap justify-center gap-2.5">
            {!isMobile && (
              <Button onClick={actions.handlePickFolder}>
                {i18n.openFolder}
              </Button>
            )}
            <Button
              variant={isMobile ? 'default' : 'outline'}
              onClick={actions.handleCreateNoteTrigger}
            >
              {i18n.newNote}
            </Button>
            {!isMobile && (
              <Button variant="ghost" onClick={actions.handlePickFile}>
                {i18n.openFile}
              </Button>
            )}
          </div>
        </section>
      )}
    </main>
  );

  return (
    <div
      className={cn(
        'flex h-[var(--nb-viewport-height,100dvh)] w-full overflow-hidden bg-tray pt-[env(safe-area-inset-top,0px)] pr-[env(safe-area-inset-right,0px)] pl-[env(safe-area-inset-left,0px)] text-foreground transition-[background-color,color] duration-200',
        isMobile ? 'flex-col' : 'flex-row',
      )}
    >
      {isMobile ? (
        <>
          {topBarNode}
          {editorMainNode}
        </>
      ) : (
        <>
          <SidebarTree
            collapsed={!sidebarOpen}
            activeTab={effectiveSidebarTab}
            hasActiveDoc={activeDoc !== null}
            docSessionKey={docSessionKey}
            headings={headings}
            activeHeadingIndex={resolvedActiveHeadingIndex}
            workspaceRoot={workspaceRoot}
            fileTree={fileTree}
            activeDocPath={activeDoc?.path ?? null}
            recentWorkspaces={recentWorkspaces}
            recentFiles={recentFiles}
            onSelectTab={setSidebarTab}
            onSelectHeading={handleSelectHeading}
            onSelectFile={(path) =>
              dirtyGuard.runWithGuard(() => actions.loadDocumentByPath(path))
            }
            onSelectRecentWorkspace={(path) =>
              dirtyGuard.runWithGuard(() => actions.openWorkspaceFolder(path))
            }
            onCreateFile={(parentDir) =>
              actions.openFileModal({ kind: 'create-file', parentDir })
            }
            onCreateFolder={(parentDir) =>
              actions.openFileModal({ kind: 'create-folder', parentDir })
            }
            onRenameEntry={(node) =>
              actions.openFileModal({ kind: 'rename', node })
            }
            onDeleteEntry={(node) =>
              actions.openFileModal({ kind: 'delete', node })
            }
          />
          <div
            className={cn(
              'flex min-h-0 min-w-0 flex-1 transition-[padding] duration-200',
              sidebarOpen ? 'py-2.5 pr-2.5 pl-0' : 'p-2.5',
            )}
          >
            <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-sheet border border-border bg-sheet shadow-sheet transition-[background-color,border-color,box-shadow] duration-200">
              {topBarNode}
              {editorMainNode}
            </div>
          </div>
        </>
      )}

      {isMobile && (
        <MobileDrawer
          open={mobileDrawerOpen}
          activeTab={effectiveSidebarTab}
          docSessionKey={docSessionKey}
          headings={headings}
          activeHeadingIndex={resolvedActiveHeadingIndex}
          workspaceRoot={workspaceRoot}
          fileTree={fileTree}
          activeDocPath={activeDoc?.path ?? null}
          hasActiveDoc={activeDoc !== null}
          onClose={() => setMobileDrawerOpen(false)}
          onSelectTab={setSidebarTab}
          onSelectHeading={handleSelectHeading}
          onSelectFile={(path) =>
            dirtyGuard.runWithGuard(() => actions.loadDocumentByPath(path))
          }
          onCreateNote={(parentDir) => {
            setMobileDrawerOpen(false);
            actions.openFileModal({ kind: 'create-file', parentDir });
          }}
          onRenameEntry={(node) =>
            actions.openFileModal({ kind: 'rename', node })
          }
          onDeleteEntry={(node) =>
            actions.openFileModal({ kind: 'delete', node })
          }
          onImportNote={actions.handleImportNote}
          onExportNote={() => {
            void actions.handleExportNote();
          }}
        />
      )}

      <UnsavedDialog
        open={dirtyGuard.dialogOpen}
        docName={activeDoc?.name || i18n.untitledName}
        busy={dirtyGuard.busy}
        onSaveAndContinue={() => {
          void dirtyGuard.handleSaveAndContinue(actions.handleSave);
        }}
        onDiscard={() => {
          void dirtyGuard.handleDiscard();
        }}
        onCancel={dirtyGuard.handleCancel}
      />

      <FileActionDialog
        modal={actions.fileModal}
        errorText={actions.fileModalError}
        busy={actions.fileModalBusy}
        onCancel={actions.closeFileModal}
        onSubmitName={(value) => {
          void actions.handleFileModalSubmit(value);
        }}
        onConfirmDelete={() => {
          void actions.handleConfirmDelete();
        }}
      />

      <UpdateDialog
        open={updateDialogOpen}
        status={updateStatus}
        currentVersion={updateCurrentVersion}
        updateInfo={updateInfo}
        progress={updateProgress}
        errorCode={updateErrorCode}
        errorMessage={updateErrorMessage}
        onOpenChange={setUpdateDialogOpen}
        onStartDownload={() => {
          void startUpdateDownload();
        }}
        onCancelDownload={() => {
          void cancelUpdateDownload();
        }}
        onInstall={() => {
          void requestUpdateInstall(dirtyGuard.runWithGuard);
        }}
        onSkipVersion={skipCurrentVersion}
        onOpenPermissionSettings={() => {
          void openPermissionSettings();
        }}
        onOpenReleases={() => {
          void openReleasesFallback();
        }}
      />
    </div>
  );
}
