import { FileActionDialog } from '@/components/FileActionDialog';
import { MarkdownEditorPane } from '@/components/MarkdownEditorPane';
import { MobileDrawer } from '@/components/MobileDrawer';
import { SidebarTree } from '@/components/SidebarTree';
import { SourceEditor } from '@/components/SourceEditor';
import { TopBar } from '@/components/TopBar';
import { UnsavedDialog } from '@/components/UnsavedDialog';
import { Button } from '@/components/ui/button';
import { useDirtyGuard } from '@/hooks/useDirtyGuard';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { useThemeSync } from '@/hooks/useThemeSync';
import { useViewportAvoidance } from '@/hooks/useViewportAvoidance';
import { useI18n } from '@/i18n/useI18n';
import { useWorkspaceActions } from '@/pages/editor-workspace/hooks/useWorkspaceActions';
import { useDocumentStore } from '@/stores/documentStore';
import { usePreferencesStore } from '@/stores/preferencesStore';
import { useWorkspaceStore } from '@/stores/workspaceStore';
import { cn } from '@/lib/utils';

/** 工作区与编辑器主页面 */
export function EditorWorkspacePage() {
  const i18n = useI18n();
  const isMobile = useWorkspaceStore((state) => state.isMobile);
  const workspaceRoot = useWorkspaceStore((state) => state.workspaceRoot);
  const fileTree = useWorkspaceStore((state) => state.fileTree);
  const sidebarOpen = useWorkspaceStore((state) => state.sidebarOpen);
  const mobileDrawerOpen = useWorkspaceStore(
    (state) => state.mobileDrawerOpen,
  );
  const toggleSidebar = useWorkspaceStore((state) => state.toggleSidebar);
  const setMobileDrawerOpen = useWorkspaceStore(
    (state) => state.setMobileDrawerOpen,
  );

  const activeDoc = useDocumentStore((state) => state.activeDoc);
  const editorMode = useDocumentStore((state) => state.editorMode);
  const currentMarkdown = useDocumentStore((state) => state.currentMarkdown);
  const isDirty = useDocumentStore((state) => state.isDirty);
  const docSessionKey = useDocumentStore((state) => state.docSessionKey);
  const updateContent = useDocumentStore((state) => state.updateContent);

  const theme = usePreferencesStore((state) => state.theme);
  const resolvedTheme = usePreferencesStore((state) => state.resolvedTheme);
  const locale = usePreferencesStore((state) => state.locale);
  const recentWorkspaces = usePreferencesStore(
    (state) => state.recentWorkspaces,
  );
  const recentFiles = usePreferencesStore((state) => state.recentFiles);
  const setTheme = usePreferencesStore((state) => state.setTheme);
  const setLocale = usePreferencesStore((state) => state.setLocale);

  useThemeSync();
  useViewportAvoidance(isMobile);
  const dirtyGuard = useDirtyGuard();
  const actions = useWorkspaceActions(dirtyGuard.runWithGuard);

  useKeyboardShortcuts({
    onSave: () => {
      void actions.handleSave();
    },
    onOpenFile: () => {
      if (!isMobile) actions.handlePickFile();
    },
  });

  const editorSessionKey = `${docSessionKey}-${actions.sourceReturnKey}`;

  return (
    <div className="flex h-[var(--nb-viewport-height,100dvh)] w-full flex-col bg-background pt-[env(safe-area-inset-top,0px)] pr-[env(safe-area-inset-right,0px)] pl-[env(safe-area-inset-left,0px)] text-foreground transition-[background-color,color] duration-200">
      <TopBar
        isMobile={isMobile}
        docName={activeDoc?.name ?? null}
        isDirty={isDirty}
        readOnly={activeDoc?.readOnly ?? false}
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
        onSelectTheme={setTheme}
        onSelectLocale={setLocale}
      />

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {!isMobile && (
          <SidebarTree
            collapsed={!sidebarOpen}
            workspaceRoot={workspaceRoot}
            fileTree={fileTree}
            activeDocPath={activeDoc?.path ?? null}
            recentWorkspaces={recentWorkspaces}
            recentFiles={recentFiles}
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
        )}

        <main className="flex min-h-0 min-w-0 flex-1 flex-col bg-background pb-[env(safe-area-inset-bottom,0px)]">
          {activeDoc ? (
            <div
              className={cn(
                'min-h-0 flex-1 overflow-y-auto',
                isMobile ? 'px-3.5 pt-3 pb-9' : 'px-6 pt-5 pb-12',
              )}
            >
              {editorMode === 'wysiwyg' ? (
                <MarkdownEditorPane
                  editorKey={editorSessionKey}
                  docPath={activeDoc.path}
                  docDir={activeDoc.parentDir}
                  portableMarkdown={currentMarkdown}
                  readOnly={activeDoc.readOnly}
                  theme={resolvedTheme}
                  locale={locale}
                  onChangePortable={updateContent}
                  onErrorNotice={(msg) => actions.showNotice(msg, true)}
                />
              ) : (
                <SourceEditor
                  value={currentMarkdown}
                  readOnly={activeDoc.readOnly}
                  onChange={updateContent}
                />
              )}
            </div>
          ) : (
            <section className="flex h-full flex-col items-center justify-center gap-3 px-6 py-8 text-center">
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
      </div>

      {isMobile && (
        <MobileDrawer
          open={mobileDrawerOpen}
          workspaceRoot={workspaceRoot}
          fileTree={fileTree}
          activeDocPath={activeDoc?.path ?? null}
          hasActiveDoc={activeDoc !== null}
          onClose={() => setMobileDrawerOpen(false)}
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
    </div>
  );
}
