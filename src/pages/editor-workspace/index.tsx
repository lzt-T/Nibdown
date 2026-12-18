import { FileActionDialog } from '@/components/FileActionDialog';
import { MarkdownEditorPane } from '@/components/MarkdownEditorPane';
import { MobileDrawer } from '@/components/MobileDrawer';
import { SidebarTree } from '@/components/SidebarTree';
import { SourceEditor } from '@/components/SourceEditor';
import { TopBar } from '@/components/TopBar';
import { UnsavedDialog } from '@/components/UnsavedDialog';
import { useDirtyGuard } from '@/hooks/useDirtyGuard';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { useThemeSync } from '@/hooks/useThemeSync';
import { useViewportAvoidance } from '@/hooks/useViewportAvoidance';
import { useI18n } from '@/i18n/useI18n';
import { useWorkspaceActions } from '@/pages/editor-workspace/hooks/useWorkspaceActions';
import { useDocumentStore } from '@/stores/documentStore';
import { usePreferencesStore } from '@/stores/preferencesStore';
import { useWorkspaceStore } from '@/stores/workspaceStore';
import type { ThemePreference } from '@/types/preferences';

const THEME_CYCLE: Record<ThemePreference, ThemePreference> = {
  light: 'dark',
  dark: 'system',
  system: 'light',
};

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
    <div className="nb-shell">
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
        onCycleTheme={() => setTheme(THEME_CYCLE[theme])}
        onToggleLocale={() =>
          setLocale(locale === 'zh-CN' ? 'en-US' : 'zh-CN')
        }
      />

      <div className="nb-body">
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

        <main className="nb-editor-stage">
          {activeDoc ? (
            <div className="nb-editor-scroll">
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
            <section className="nb-empty-state">
              <h1 className="nb-empty-title">{i18n.emptyDocumentTitle}</h1>
              <p className="nb-empty-desc">
                {workspaceRoot
                  ? i18n.emptyDocumentDesc
                  : i18n.emptyWorkspaceDesc}
              </p>
              <div className="nb-empty-actions">
                {!isMobile && (
                  <button
                    type="button"
                    className="nb-text-btn nb-primary-btn"
                    onClick={actions.handlePickFolder}
                  >
                    {i18n.openFolder}
                  </button>
                )}
                <button
                  type="button"
                  className="nb-text-btn"
                  onClick={actions.handleCreateNoteTrigger}
                >
                  {i18n.newNote}
                </button>
                {!isMobile && (
                  <button
                    type="button"
                    className="nb-text-btn"
                    onClick={actions.handlePickFile}
                  >
                    {i18n.openFile}
                  </button>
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

      {actions.notice && (
        <div
          className={`nb-toast ${actions.notice.isError ? 'is-error' : ''}`}
          role="status"
        >
          {actions.notice.text}
        </div>
      )}
    </div>
  );
}
