import {
  Download,
  FilePlus2,
  FileText,
  MoreHorizontal,
  Pencil,
  Settings,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { DocumentOutline } from '@/components/DocumentOutline';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { useI18n } from '@/i18n/useI18n';
import { cn } from '@/lib/utils';
import { useWorkspaceStore } from '@/stores/workspaceStore';
import type { OutlineHeading } from '@/services/markdown/outline';
import type { SidebarTab, WorkspaceNode } from '@/types/workspace';

interface MobileDrawerProps {
  /** 可选受控开关状态；未传入时内部自订阅 workspaceStore，避免外层整页重渲染 */
  open?: boolean;
  activeTab: SidebarTab;
  docSessionKey: string | number;
  headings: OutlineHeading[];
  /** 当前文档标签 ID，透传给大纲组件以细粒度订阅高亮索引 */
  activeTabId?: string | null;
  workspaceRoot: string | null;
  fileTree: WorkspaceNode[];
  activeDocPath: string | null;
  hasActiveDoc: boolean;
  currentVersion?: string | null;
  hasUnreadUpdate?: boolean;
  /** 可选受控关闭回调；未传入时直接关闭 workspaceStore 中的抽屉状态 */
  onClose?: () => void;
  onSelectTab: (tab: SidebarTab) => void;
  onSelectHeading: (heading: OutlineHeading) => void;
  onSelectFile: (path: string) => void;
  onCreateNote: (parentDir: string) => void;
  onRenameEntry: (node: WorkspaceNode) => void;
  onDeleteEntry: (node: WorkspaceNode) => void;
  onImportNote: () => void;
  onExportNote: () => void;
  onOpenSettings: () => void;
}

function flattenMarkdownNodes(nodes: WorkspaceNode[]): WorkspaceNode[] {
  const result: WorkspaceNode[] = [];
  for (const node of nodes) {
    if (node.isDir) {
      result.push(...flattenMarkdownNodes(node.children));
    } else {
      result.push(node);
    }
  }
  return result;
}

/** 移动端左侧滑出式笔记列表抽屉（适配安全区与单点更多菜单防误触） */
export function MobileDrawer({
  open,
  activeTab,
  docSessionKey,
  headings,
  activeTabId = null,
  workspaceRoot,
  fileTree,
  activeDocPath,
  hasActiveDoc,
  currentVersion = null,
  hasUnreadUpdate = false,
  onClose,
  onSelectTab,
  onSelectHeading,
  onSelectFile,
  onCreateNote,
  onRenameEntry,
  onDeleteEntry,
  onImportNote,
  onExportNote,
  onOpenSettings,
}: MobileDrawerProps) {
  const i18n = useI18n();
  const storeOpen = useWorkspaceStore((state) => state.mobileDrawerOpen);
  const setStoreOpen = useWorkspaceStore((state) => state.setMobileDrawerOpen);
  const resolvedOpen = open ?? storeOpen;
  const handleClose = onClose ?? (() => setStoreOpen(false));
  const flatFiles = flattenMarkdownNodes(fileTree);

  /** 粗指针（触摸移动端）跳过自动聚焦，避免开/关抽屉首帧产生焦点框与滚动抖动 */
  const preventTouchAutoFocus = (event: Event) => {
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches
    ) {
      event.preventDefault();
    }
  };

  /** 先关闭菜单与抽屉再打开弹窗，规避嵌套 Overlay 的 pointer-events 锁定残留 */
  const openActionAfterClose = (action: () => void) => {
    handleClose();
    window.setTimeout(action, 0);
  };

  return (
    <Sheet
      open={resolvedOpen}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) handleClose();
      }}
    >
      <SheetContent
        side="left"
        className="pt-[var(--nb-safe-area-top)] pb-[var(--nb-safe-area-bottom)] pl-[var(--nb-safe-area-left)]"
        aria-describedby={undefined}
        onOpenAutoFocus={preventTouchAutoFocus}
        onCloseAutoFocus={preventTouchAutoFocus}
      >
        <div className="flex items-center justify-between gap-1.5 px-3 pt-2.5 pb-2">
          <SheetTitle className="truncate">
            {activeTab === 'outline' ? i18n.sidebarTabOutline : i18n.mobileNotesTitle}
          </SheetTitle>
          <div className="flex items-center gap-1">
            {activeTab === 'files' && workspaceRoot && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => openActionAfterClose(() => onCreateNote(workspaceRoot))}
                title={i18n.newNote}
                aria-label={i18n.newNote}
              >
                <FilePlus2 className="size-4" />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              onClick={handleClose}
              aria-label={i18n.cancel}
            >
              <X className="size-4" />
            </Button>
          </div>
        </div>

        <div className="px-3 pb-2">
          <div
            className="grid h-[28px] grid-cols-2 items-center rounded-sm bg-segmented-track p-[2px]"
            role="tablist"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'files'}
              className={cn(
                'flex h-full items-center justify-center whitespace-nowrap rounded-[6px] border px-2 text-xs leading-none outline-none transition-[background-color,color,border-color,box-shadow] duration-150 focus-visible:ring-2 focus-visible:ring-ring/40',
                activeTab === 'files'
                  ? 'border-segmented-active-border bg-segmented-active font-medium text-foreground shadow-glaze-sm'
                  : 'border-transparent bg-transparent text-muted-foreground hover:text-foreground',
              )}
              onClick={() => onSelectTab('files')}
            >
              {i18n.sidebarTabFiles}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'outline'}
              disabled={!hasActiveDoc}
              className={cn(
                'flex h-full items-center justify-center whitespace-nowrap rounded-[6px] border px-2 text-xs leading-none outline-none transition-[background-color,color,border-color,box-shadow] duration-150 focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-45',
                activeTab === 'outline'
                  ? 'border-segmented-active-border bg-segmented-active font-medium text-foreground shadow-glaze-sm'
                  : 'border-transparent bg-transparent text-muted-foreground hover:text-foreground disabled:hover:text-muted-foreground',
              )}
              onClick={() => onSelectTab('outline')}
            >
              {i18n.sidebarTabOutline}
            </button>
          </div>
        </div>

        {activeTab === 'outline' ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <DocumentOutline
              key={docSessionKey}
              variant="drawer"
              headings={headings}
              activeTabId={activeTabId}
              onSelectHeading={(heading) =>
                openActionAfterClose(() => onSelectHeading(heading))
              }
            />
          </div>
        ) : (
          <>
            <div className="flex items-center gap-1.5 px-3 pb-2">
              <Button
                variant="outline"
                size="sm"
                className="flex-1"
                onClick={() => openActionAfterClose(onImportNote)}
              >
                <Download className="size-3.5" />
                <span>{i18n.importNote}</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="flex-1"
                disabled={!hasActiveDoc}
                onClick={() => openActionAfterClose(onExportNote)}
              >
                <Upload className="size-3.5" />
                <span>{i18n.exportNote}</span>
              </Button>
            </div>

            <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2.5 pt-1 pb-3">
              {flatFiles.map((node) => {
                const isActive = activeDocPath === node.path;
                return (
                  <div
                    key={node.path}
                    className={cn(
                      'flex w-full items-center gap-1 rounded-sm px-2.5 py-1 text-[13px] transition-colors',
                      isActive
                        ? 'bg-accent-soft font-medium text-accent-brand'
                        : 'text-muted-foreground hover:bg-hover hover:text-foreground',
                    )}
                  >
                    <button
                      type="button"
                      className="flex min-w-0 flex-1 items-center gap-2 border-none bg-transparent py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                      onClick={() => {
                        handleClose();
                        onSelectFile(node.path);
                      }}
                    >
                      <FileText className="size-4 shrink-0" />
                      <span className="truncate">{node.name}</span>
                    </button>

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={i18n.moreActions}
                          title={i18n.moreActions}
                        >
                          <MoreHorizontal className="size-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onSelect={() => openActionAfterClose(() => onRenameEntry(node))}
                        >
                          <Pencil />
                          <span>{i18n.rename}</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          variant="destructive"
                          onSelect={() => openActionAfterClose(() => onDeleteEntry(node))}
                        >
                          <Trash2 />
                          <span>{i18n.delete}</span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {/* 抽屉底部收口为单一设置入口，避免与设置中心重复展示主题与语言控件 */}
        <div className="shrink-0 border-t border-border px-2.5 py-2">
          <button
            type="button"
            className="flex w-full items-center gap-2 rounded-sm px-2.5 py-2 text-left text-[13px] font-medium text-muted-foreground outline-none transition-colors hover:bg-hover hover:text-foreground active:bg-active focus-visible:ring-2 focus-visible:ring-ring/40"
            onClick={() => openActionAfterClose(onOpenSettings)}
          >
            <Settings className="size-4 shrink-0" />
            <span className="flex-1 truncate">{i18n.settingsTitle}</span>
            {hasUnreadUpdate && (
              <span
                className="size-1.5 shrink-0 rounded-full bg-accent-brand"
                aria-hidden="true"
              />
            )}
            {currentVersion && (
              <span className="text-[11px] font-normal text-text-muted tabular-nums">
                v{currentVersion}
              </span>
            )}
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
