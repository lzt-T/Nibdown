import {
  Suspense,
  lazy,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { BrandMark } from '@/components/BrandMark';
import { DocumentTabBar } from '@/components/DocumentTabBar';
import { FileActionDialog } from '@/components/FileActionDialog';
import { MarkdownEditorPane } from '@/components/MarkdownEditorPane';
import { MobileDrawer } from '@/components/MobileDrawer';
import { MobileTabSwitcher } from '@/components/MobileTabSwitcher';
import { SettingsDialog } from '@/components/SettingsDialog';
import { SidebarTree } from '@/components/SidebarTree';
import { TopBar } from '@/components/TopBar';
import { UnsavedDialog } from '@/components/UnsavedDialog';
import { UpdateDialog } from '@/components/UpdateDialog';
import { Button } from '@/components/ui/button';
import { useAutoSave, WYSIWYG_FLUSH_DELAY_MS } from '@/hooks/useAutoSave';
import { useDesktopNarrowViewport } from '@/hooks/useDesktopNarrowViewport';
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
import { selectActiveTab, useDocumentStore } from '@/stores/documentStore';
import { usePreferencesStore } from '@/stores/preferencesStore';
import {
  STARTUP_UPDATE_CHECK_DELAY_MS,
  useUpdaterStore,
} from '@/stores/updaterStore';
import { useWorkspaceStore } from '@/stores/workspaceStore';
import { cn } from '@/lib/utils';
import type { DocumentTab } from '@/types/document';
import {
  EDITOR_PAGE_WIDTH_MAP,
  resolveSourceFontSize,
  type AppLocale,
  type ResolvedTheme,
} from '@/types/preferences';
import type { SidebarTab } from '@/types/workspace';

/** 按需懒加载 CodeMirror 6 源码编辑器，避免增加首屏同步包体积 */
const SourceEditor = lazy(() =>
  import('@/components/SourceEditor').then((module) => ({
    default: module.SourceEditor,
  })),
);

/** LRU 保活的编辑器实例上限（切换已缓存标签零重建、零闪烁） */
const MAX_CACHED_EDITORS = 6;

/** 计算当前文档在顶栏或切换器中展示的轻量父目录路径副标 */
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
      return rootName || null;
    }
    if (
      normParent.startsWith(`${normRoot}/`) ||
      normParent.startsWith(`${normRoot}\\`)
    ) {
      return normParent.slice(normRoot.length + 1).replace(/[\\/]+/g, ' / ');
    }
  }
  const folder = normParent.split(/[\\/]/).filter(Boolean).pop();
  return folder || null;
}

interface CachedEditorSlotProps {
  tab: DocumentTab;
  isTabActive: boolean;
  theme: ResolvedTheme;
  locale: AppLocale;
  isMobile: boolean;
  sourceLineWrap: boolean;
  sourceShowLineNumbers: boolean;
  headings: OutlineHeading[];
  onRegisterNavHandle: (key: string, handle: EditorNavigationHandle | null) => void;
  onUpdateContent: (next: string, tabId: string) => void;
  onErrorNotice: (message: string) => void;
  onActiveHeadingChange: (index: number | null) => void;
  onRecentInput: () => void;
}

/** 单个保活编辑器槽位（memo 隔离非当前标签与外壳状态更新导致的重渲染） */
const CachedEditorSlot = memo(function CachedEditorSlot({
  tab,
  isTabActive,
  theme,
  locale,
  isMobile,
  sourceLineWrap,
  sourceShowLineNumbers,
  headings,
  onRegisterNavHandle,
  onUpdateContent,
  onErrorNotice,
  onActiveHeadingChange,
  onRecentInput,
}: CachedEditorSlotProps) {
  const slotEditorKey = `${tab.id}-${tab.sessionKey}-${tab.sourceReturnKey}`;
  const handleKey = `${tab.id}:${tab.editorMode}`;

  const handleRef = useCallback(
    (handle: EditorNavigationHandle | null) => {
      onRegisterNavHandle(handleKey, handle);
    },
    [handleKey, onRegisterNavHandle],
  );

  const handleChange = useCallback(
    (next: string) => {
      onUpdateContent(next, tab.id);
    },
    [onUpdateContent, tab.id],
  );

  return (
    <div
      aria-hidden={!isTabActive}
      ref={(el) => {
        if (el) {
          (el as HTMLElement & { inert?: boolean }).inert = !isTabActive;
        }
      }}
      className={cn(
        'absolute inset-0 flex min-h-0 flex-col bg-sheet',
        isTabActive ? 'visible z-10' : 'invisible pointer-events-none z-0',
      )}
    >
      {tab.editorMode === 'wysiwyg' ? (
        <MarkdownEditorPane
          ref={handleRef}
          editorKey={slotEditorKey}
          docPath={tab.path}
          docDir={tab.parentDir}
          portableMarkdown={tab.currentMarkdown}
          readOnly={tab.readOnly}
          theme={theme}
          locale={locale}
          isMobile={isMobile}
          headingsCount={isTabActive ? headings.length : 0}
          isActive={isTabActive}
          initialScrollTop={tab.scrollTopWysiwyg}
          initialScrollSnapshot={tab.scrollAnchorWysiwyg}
          onChangePortable={handleChange}
          onErrorNotice={onErrorNotice}
          onActiveHeadingChange={isTabActive ? onActiveHeadingChange : undefined}
          onRecentInput={onRecentInput}
        />
      ) : (
        <div className="min-h-0 flex-1 overflow-hidden">
          <Suspense fallback={null}>
            <SourceEditor
              ref={handleRef}
              key={slotEditorKey}
              value={tab.currentMarkdown}
              readOnly={tab.readOnly}
              theme={theme}
              isMobile={isMobile}
              lineWrap={sourceLineWrap}
              showLineNumbers={sourceShowLineNumbers}
              headings={isTabActive ? headings : []}
              isActive={isTabActive}
              initialScrollTop={tab.scrollTopSource}
              initialScrollSnapshot={tab.scrollAnchorSource}
              onChange={handleChange}
              onActiveHeadingChange={
                isTabActive ? onActiveHeadingChange : undefined
              }
            />
          </Suspense>
        </div>
      )}
    </div>
  );
});

/** 晴空釉瓷工作区与多标签编辑器主页面（桌面端托盘+融合标签+浮页，移动端满幅+切换面板） */
export function EditorWorkspacePage() {
  const i18n = useI18n();
  const isMobile = useWorkspaceStore((state) => state.isMobile);
  const workspaceRoot = useWorkspaceStore((state) => state.workspaceRoot);
  const fileTree = useWorkspaceStore((state) => state.fileTree);
  const sidebarOpen = useWorkspaceStore((state) => state.sidebarOpen);
  const sidebarTab = useWorkspaceStore((state) => state.sidebarTab);
  const setSidebarOpen = useWorkspaceStore((state) => state.setSidebarOpen);
  const toggleSidebar = useWorkspaceStore((state) => state.toggleSidebar);
  const setSidebarTab = useWorkspaceStore((state) => state.setSidebarTab);
  const toggleOutlinePanel = useWorkspaceStore(
    (state) => state.toggleOutlinePanel,
  );

  const tabs = useDocumentStore((state) => state.tabs);
  const activeTabId = useDocumentStore((state) => state.activeTabId);
  const activeTab = useDocumentStore(selectActiveTab);
  const updateContent = useDocumentStore((state) => state.updateContent);
  const setTabScrollSnapshot = useDocumentStore(
    (state) => state.setTabScrollSnapshot,
  );
  const setTabActiveHeading = useDocumentStore(
    (state) => state.setTabActiveHeading,
  );

  const theme = usePreferencesStore((state) => state.theme);
  const resolvedTheme = usePreferencesStore((state) => state.resolvedTheme);
  const locale = usePreferencesStore((state) => state.locale);
  const editorFontSize = usePreferencesStore((state) => state.editorFontSize);
  const editorPageWidth = usePreferencesStore((state) => state.editorPageWidth);
  const sourceLineWrap = usePreferencesStore((state) => state.sourceLineWrap);
  const sourceShowLineNumbers = usePreferencesStore(
    (state) => state.sourceShowLineNumbers,
  );
  const autoSave = usePreferencesStore((state) => state.autoSave);
  const recentWorkspaces = usePreferencesStore(
    (state) => state.recentWorkspaces,
  );
  const recentFiles = usePreferencesStore((state) => state.recentFiles);
  const setTheme = usePreferencesStore((state) => state.setTheme);
  const setAutoSave = usePreferencesStore((state) => state.setAutoSave);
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

  const [cachedTabIds, setCachedTabIds] = useState<string[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const isNarrowDesktop = useDesktopNarrowViewport(isMobile);
  const prevNarrowDesktopRef = useRef<boolean | null>(null);
  const wideSidebarOpenRef = useRef(true);

  const editorMainRef = useRef<HTMLElement | null>(null);
  const navHandlesRef = useRef<Map<string, EditorNavigationHandle>>(new Map());
  const lastWysiwygInputAtRef = useRef(0);

  const registerNavHandle = useCallback(
    (key: string, handle: EditorNavigationHandle | null) => {
      if (handle) {
        navHandlesRef.current.set(key, handle);
      } else {
        navHandlesRef.current.delete(key);
      }
    },
    [],
  );

  const translateError = useCallback(
    (err: unknown) => translateStorageError(err, i18n),
    [i18n],
  );
  const showErrorNotice = useCallback((message: string) => {
    toast.error(message);
  }, []);

  const captureActiveScroll = useCallback(() => {
    const current = selectActiveTab(useDocumentStore.getState());
    if (!current || !current.loaded) return;
    const handle = navHandlesRef.current.get(
      `${current.id}:${current.editorMode}`,
    );
    if (handle) {
      setTabScrollSnapshot(
        current.id,
        current.editorMode,
        handle.getScrollSnapshot(),
      );
    }
    // 失焦收起离开标签的选区工具栏与 Slash 菜单，避免残留在新标签上方
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && editorMainRef.current?.contains(focused)) {
      focused.blur();
    }
  }, [setTabScrollSnapshot]);

  const waitPendingWysiwygInput = useCallback(async () => {
    const current = selectActiveTab(useDocumentStore.getState());
    if (!current || current.editorMode !== 'wysiwyg' || current.readOnly) {
      return;
    }
    const elapsed = performance.now() - lastWysiwygInputAtRef.current;
    if (lastWysiwygInputAtRef.current > 0 && elapsed < WYSIWYG_FLUSH_DELAY_MS) {
      await new Promise<void>((resolve) => {
        window.setTimeout(resolve, WYSIWYG_FLUSH_DELAY_MS - elapsed);
      });
    }
  }, []);

  useThemeSync();
  useViewportAvoidance(isMobile);

  // 桌面宽窄切换时自动收起/恢复侧边栏，避免窄窗下浮页被挤压，同时记住宽屏偏好
  useEffect(() => {
    if (isMobile) {
      prevNarrowDesktopRef.current = null;
      return;
    }
    const prev = prevNarrowDesktopRef.current;
    prevNarrowDesktopRef.current = isNarrowDesktop;

    if (prev === null) {
      if (isNarrowDesktop) {
        wideSidebarOpenRef.current = true;
        setSidebarOpen(false);
      }
      return;
    }

    if (!prev && isNarrowDesktop) {
      wideSidebarOpenRef.current = useWorkspaceStore.getState().sidebarOpen;
      setSidebarOpen(false);
    } else if (prev && !isNarrowDesktop) {
      setSidebarOpen(wideSidebarOpenRef.current);
    }
  }, [isMobile, isNarrowDesktop, setSidebarOpen]);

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
    flushTabsIfAutoSave: autoSaveController.flushTabsAutoSave,
  });
  const actions = useWorkspaceActions(
    dirtyGuard.runWithGuard,
    autoSaveController,
    { captureActiveScroll, waitPendingWysiwygInput },
  );

  const hasOpenTabs = tabs.length > 0;
  const activeEditorMode = activeTab?.editorMode ?? 'wysiwyg';
  const activeCurrentMarkdown = activeTab?.currentMarkdown ?? '';
  const activeTabLoaded = Boolean(activeTab?.loaded);

  const headings = useMemo(
    () =>
      activeTab && activeTab.loaded
        ? extractMarkdownHeadings(activeCurrentMarkdown)
        : [],
    [activeTab, activeCurrentMarkdown],
  );
  const effectiveSidebarTab: SidebarTab = activeTab ? sidebarTab : 'files';

  useEffect(() => {
    if (!activeTab && sidebarTab === 'outline') {
      setSidebarTab('files');
    }
  }, [activeTab, sidebarTab, setSidebarTab]);

  useEffect(() => {
    if (!hasOpenTabs && useWorkspaceStore.getState().mobileTabSwitcherOpen) {
      useWorkspaceStore.getState().setMobileTabSwitcherOpen(false);
    }
  }, [hasOpenTabs]);

  // 维护 LRU 保活标签队列，超出上限淘汰时先捕获滚动锚点快照再卸载
  useEffect(() => {
    setCachedTabIds((prev) => {
      const tabById = new Map(tabs.map((tab) => [tab.id, tab]));
      const next = prev.filter((id) => {
        const item = tabById.get(id);
        return Boolean(item && item.loaded);
      });

      if (activeTabId) {
        const active = tabById.get(activeTabId);
        if (active?.loaded) {
          const existingIdx = next.indexOf(activeTabId);
          if (existingIdx >= 0) {
            next.splice(existingIdx, 1);
          }
          next.unshift(activeTabId);
        }
      }

      if (next.length > MAX_CACHED_EDITORS) {
        const evicted = next.splice(MAX_CACHED_EDITORS);
        for (const evictedId of evicted) {
          const evictedTab = tabById.get(evictedId);
          if (!evictedTab) continue;
          const handle = navHandlesRef.current.get(
            `${evictedTab.id}:${evictedTab.editorMode}`,
          );
          if (handle) {
            setTabScrollSnapshot(
              evictedTab.id,
              evictedTab.editorMode,
              handle.getScrollSnapshot(),
            );
          }
        }
      }

      if (
        next.length === prev.length &&
        next.every((id, index) => id === prev[index])
      ) {
        return prev;
      }
      return next;
    });
  }, [activeTabId, activeTabLoaded, setTabScrollSnapshot, tabs]);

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

  const handleActiveHeadingChange = useCallback(
    (index: number | null) => {
      if (activeTabId) {
        setTabActiveHeading(activeTabId, index);
      }
    },
    [activeTabId, setTabActiveHeading],
  );

  const handleToggleNavigation = useCallback(() => {
    const ws = useWorkspaceStore.getState();
    if (ws.isMobile) {
      ws.setMobileDrawerOpen(!ws.mobileDrawerOpen);
    } else {
      toggleSidebar();
    }
  }, [toggleSidebar]);

  const handleCloseSidebarOverlay = useCallback(() => {
    setSidebarOpen(false);
  }, [setSidebarOpen]);

  const handleOpenTabSwitcher = useCallback(() => {
    useWorkspaceStore.getState().setMobileTabSwitcherOpen(true);
  }, []);

  const handleEditorErrorNotice = useCallback(
    (msg: string) => {
      actions.showNotice(msg, true);
    },
    [actions.showNotice],
  );

  const handleEditorRecentInput = useCallback(() => {
    lastWysiwygInputAtRef.current = performance.now();
  }, []);

  const handleOpenSettings = useCallback(() => {
    setSettingsOpen(true);
  }, []);

  const handleCheckUpdateFromSettings = useCallback(() => {
    setSettingsOpen(false);
    // 等设置弹窗卸载帧结束后再打开更新弹窗，避免双层 Radix 焦点锁冲突
    window.setTimeout(() => {
      void checkForUpdate({ silent: false });
    }, 0);
  }, [checkForUpdate]);

  const handleClearedRecent = useCallback(() => {
    actions.showNotice(i18n.settingsClearRecentDone);
  }, [actions.showNotice, i18n.settingsClearRecentDone]);

  const emptyHeadings = useMemo<OutlineHeading[]>(() => [], []);

  const handleSelectHeading = (heading: OutlineHeading) => {
    if (!activeTabId) return;
    setTabActiveHeading(activeTabId, heading.index);
    const navHandle = navHandlesRef.current.get(
      `${activeTabId}:${activeEditorMode}`,
    );
    navHandle?.scrollToHeading(heading);
  };

  useKeyboardShortcuts({
    hasOpenTabs,
    onSave: () => {
      void actions.handleSave();
    },
    onOpenFile: () => {
      if (!isMobile) actions.handlePickFile();
    },
    onToggleOutline: () => {
      if (!isMobile && activeTab) toggleOutlinePanel();
    },
    onCloseTab: () => {
      if (!isMobile && activeTabId) actions.closeTabWithGuard(activeTabId);
    },
    onNextTab: () => {
      if (!isMobile) actions.cycleTab('next');
    },
    onPrevTab: () => {
      if (!isMobile) actions.cycleTab('prev');
    },
    onJumpToTab: (index) => {
      if (!isMobile) actions.jumpToTab(index);
    },
    onOpenSettings: () => {
      if (!isMobile) setSettingsOpen(true);
    },
  });

  const cachedIdSet = useMemo(() => {
    const next = new Set(cachedTabIds);
    // 同帧立即纳入已加载激活标签，避免首次切入出现一帧空白
    if (activeTab && activeTab.loaded) {
      next.add(activeTab.id);
    }
    return next;
  }, [activeTab, cachedTabIds]);

  // 按稳定 tab.id 排序渲染保活槽位，确保拖拽重排顶栏或更新 LRU 时底层 DOM 节点不移动
  const cachedTabs = useMemo(
    () =>
      tabs
        .filter((tab) => cachedIdSet.has(tab.id) && tab.loaded)
        .sort((a, b) => a.id.localeCompare(b.id)),
    [cachedIdSet, tabs],
  );

  const outlineResetKey = activeTab
    ? `${activeTab.id}-${activeTab.sessionKey}`
    : 'empty';
  const docParentLabel = getDocParentLabel(activeTab?.parentDir, workspaceRoot);
  const isFirstTabActive =
    hasOpenTabs && activeTabId !== null && tabs[0]?.id === activeTabId;

  const topBarNode = (
    <TopBar
      isMobile={isMobile}
      docName={activeTab?.name ?? null}
      hasDocPath={Boolean(activeTab?.path)}
      docParentLabel={docParentLabel}
      hideDocTitle={!isMobile && hasOpenTabs}
      openTabCount={tabs.length}
      onOpenTabSwitcher={handleOpenTabSwitcher}
      isDirty={activeTab?.isDirty ?? false}
      readOnly={activeTab?.readOnly ?? false}
      autoSave={autoSave}
      saveStatus={activeTab?.saveStatus ?? 'idle'}
      saveError={activeTab?.saveError ?? null}
      editorMode={activeEditorMode}
      theme={theme}
      hasUnreadUpdate={hasUnreadUpdate}
      onToggleNavigation={handleToggleNavigation}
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
      onOpenSettings={handleOpenSettings}
    />
  );

  const editorTypographyStyle = useMemo(
    () =>
      ({
        '--nb-editor-font-size': `${editorFontSize}px`,
        '--nb-source-font-size': `${resolveSourceFontSize(editorFontSize)}px`,
        '--nb-editor-max-width': EDITOR_PAGE_WIDTH_MAP[editorPageWidth],
      }) as CSSProperties,
    [editorFontSize, editorPageWidth],
  );

  const editorMainNode = (
    <main
      ref={editorMainRef}
      style={editorTypographyStyle}
      className={cn(
        'relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-sheet',
        isMobile && 'pb-[var(--nb-safe-area-bottom)]',
      )}
    >
      {activeTab ? (
        // 约束 CachedEditorSlot 的 absolute inset-0 在 content-box 内，确保移动端底部安全区生效
        <div className="relative min-h-0 flex-1 overflow-hidden">
          {cachedTabs.map((tab) => {
            const isTabActive = tab.id === activeTabId;
            return (
              <CachedEditorSlot
                key={tab.id}
                tab={tab}
                isTabActive={isTabActive}
                theme={resolvedTheme}
                locale={locale}
                isMobile={isMobile}
                sourceLineWrap={sourceLineWrap}
                sourceShowLineNumbers={sourceShowLineNumbers}
                headings={isTabActive ? headings : emptyHeadings}
                onRegisterNavHandle={registerNavHandle}
                onUpdateContent={updateContent}
                onErrorNotice={handleEditorErrorNotice}
                onActiveHeadingChange={handleActiveHeadingChange}
                onRecentInput={handleEditorRecentInput}
              />
            );
          })}
          {!activeTabLoaded && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-sheet text-text-muted">
              <Loader2 className="size-5 animate-spin" />
            </div>
          )}
        </div>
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
        'flex h-[var(--nb-viewport-height,100dvh)] w-full overflow-hidden bg-tray pt-[var(--nb-safe-area-top)] pr-[var(--nb-safe-area-right)] pl-[var(--nb-safe-area-left)] text-foreground transition-[background-color,color] duration-200',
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
            overlay={isNarrowDesktop}
            onCloseOverlay={handleCloseSidebarOverlay}
            activeTab={effectiveSidebarTab}
            hasActiveDoc={activeTab !== null}
            docSessionKey={outlineResetKey}
            headings={headings}
            activeTabId={activeTabId}
            workspaceRoot={workspaceRoot}
            fileTree={fileTree}
            activeDocPath={activeTab?.path ?? null}
            recentWorkspaces={recentWorkspaces}
            recentFiles={recentFiles}
            onSelectTab={setSidebarTab}
            onSelectHeading={handleSelectHeading}
            onSelectFile={(path) => {
              void actions.loadDocumentByPath(path);
            }}
            onSelectRecentWorkspace={(path) =>
              dirtyGuard.runWithGuard(() => actions.openWorkspaceFolder(path))
            }
            onOpenFolder={actions.handlePickFolder}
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
              'flex min-h-0 min-w-0 flex-1 flex-col transition-[padding] duration-200',
              !isNarrowDesktop && sidebarOpen ? 'py-2.5 pr-2.5 pl-0' : 'p-2.5',
            )}
          >
            {hasOpenTabs && (
              <DocumentTabBar
                tabs={tabs}
                activeTabId={activeTabId}
                onSelectTab={(tabId) => {
                  void actions.switchToTab(tabId);
                }}
                onCloseTab={actions.closeTabWithGuard}
                onCloseOtherTabs={actions.closeOtherTabsWithGuard}
                onCloseTabsToRight={actions.closeTabsToRightWithGuard}
                onCloseAllTabs={actions.closeAllTabsWithGuard}
                onReorderTabs={actions.reorderTabs}
                onCreateNote={actions.handleCreateNoteTrigger}
              />
            )}
            <div
              className={cn(
                'flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden border border-border bg-sheet shadow-sheet transition-[background-color,border-color,box-shadow,border-radius] duration-200',
                hasOpenTabs && isFirstTabActive
                  ? 'rounded-b-sheet rounded-tr-sheet rounded-tl-none'
                  : 'rounded-sheet',
              )}
            >
              {topBarNode}
              {editorMainNode}
            </div>
          </div>
        </>
      )}

      {isMobile && (
        <>
          <MobileDrawer
            activeTab={effectiveSidebarTab}
            docSessionKey={outlineResetKey}
            headings={headings}
            activeTabId={activeTabId}
            workspaceRoot={workspaceRoot}
            fileTree={fileTree}
            activeDocPath={activeTab?.path ?? null}
            hasActiveDoc={activeTab !== null}
            currentVersion={updateCurrentVersion}
            hasUnreadUpdate={hasUnreadUpdate}
            onSelectTab={setSidebarTab}
            onSelectHeading={handleSelectHeading}
            onSelectFile={(path) => {
              void actions.loadDocumentByPath(path);
            }}
            onCreateNote={(parentDir) => {
              useWorkspaceStore.getState().setMobileDrawerOpen(false);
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
            onOpenSettings={handleOpenSettings}
          />

          <MobileTabSwitcher
            tabs={tabs}
            activeTabId={activeTabId}
            getParentLabel={(parentDir) =>
              getDocParentLabel(parentDir, workspaceRoot)
            }
            onSelectTab={(tabId) => {
              void actions.switchToTab(tabId);
            }}
            onCloseTab={actions.closeTabWithGuard}
            onCreateNote={actions.handleCreateNoteTrigger}
          />
        </>
      )}

      <UnsavedDialog
        open={dirtyGuard.dialogOpen}
        dirtyTabs={dirtyGuard.dirtyTabs}
        busy={dirtyGuard.busy}
        onSaveAndContinue={() => {
          void dirtyGuard.handleSaveAndContinue((tabId) =>
            actions.handleSave(tabId),
          );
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

      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        isMobile={isMobile}
        currentVersion={updateCurrentVersion}
        hasUnreadUpdate={hasUnreadUpdate}
        onCheckForUpdate={handleCheckUpdateFromSettings}
        onClearedRecent={handleClearedRecent}
      />
    </div>
  );
}
