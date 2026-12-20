import { Fragment, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FilePlus2,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  MoreHorizontal,
  Pencil,
  Trash2,
} from 'lucide-react';
import { DocumentOutline } from '@/components/DocumentOutline';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useI18n } from '@/i18n/useI18n';
import { cn } from '@/lib/utils';
import type { OutlineHeading } from '@/services/markdown/outline';
import type { RecentItem } from '@/types/preferences';
import type { SidebarTab, WorkspaceNode } from '@/types/workspace';

interface SidebarTreeProps {
  collapsed: boolean;
  /** 桌面窄窗下是否以左侧浮层抽屉形式呈现 */
  overlay?: boolean;
  /** 浮层抽屉关闭回调 */
  onCloseOverlay?: () => void;
  activeTab: SidebarTab;
  hasActiveDoc: boolean;
  docSessionKey: string | number;
  headings: OutlineHeading[];
  activeTabId: string | null;
  workspaceRoot: string | null;
  fileTree: WorkspaceNode[];
  activeDocPath: string | null;
  recentWorkspaces: RecentItem[];
  recentFiles: RecentItem[];
  onSelectTab: (tab: SidebarTab) => void;
  onSelectHeading: (heading: OutlineHeading) => void;
  onSelectFile: (path: string) => void;
  onSelectRecentWorkspace: (path: string) => void;
  /** 无工作区状态下点击子栏快捷按钮打开文件夹 */
  onOpenFolder: () => void;
  onCreateFile: (parentDir: string) => void;
  onCreateFolder: (parentDir: string) => void;
  onRenameEntry: (node: WorkspaceNode) => void;
  onDeleteEntry: (node: WorkspaceNode) => void;
}

interface TreeNodeRowProps {
  node: WorkspaceNode;
  depth: number;
  activeDocPath: string | null;
  onSelectFile: (path: string) => void;
  onCreateFile: (parentDir: string) => void;
  onCreateFolder: (parentDir: string) => void;
  onRenameEntry: (node: WorkspaceNode) => void;
  onDeleteEntry: (node: WorkspaceNode) => void;
}

/** 延迟至菜单关闭帧后触发弹窗，防止 Radix pointer-events 锁定残留 */
function runAfterMenuClose(action: () => void): void {
  window.setTimeout(action, 0);
}

function TreeNodeRow({
  node,
  depth,
  activeDocPath,
  onSelectFile,
  onCreateFile,
  onCreateFolder,
  onRenameEntry,
  onDeleteEntry,
}: TreeNodeRowProps) {
  const i18n = useI18n();
  const [expanded, setExpanded] = useState(true);
  const isActive = !node.isDir && activeDocPath === node.path;

  const menuActions = [
    ...(node.isDir
      ? [
          {
            key: 'new-file',
            label: i18n.newNote,
            icon: FilePlus2,
            variant: 'default' as const,
            onSelect: () => onCreateFile(node.path),
          },
          {
            key: 'new-folder',
            label: i18n.newFolder,
            icon: FolderPlus,
            variant: 'default' as const,
            onSelect: () => onCreateFolder(node.path),
          },
        ]
      : []),
    {
      key: 'rename',
      label: i18n.rename,
      icon: Pencil,
      variant: 'default' as const,
      onSelect: () => onRenameEntry(node),
    },
    {
      key: 'delete',
      label: i18n.delete,
      icon: Trash2,
      variant: 'destructive' as const,
      onSelect: () => onDeleteEntry(node),
    },
  ];

  return (
    <div>
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <div
            className={cn(
              'group flex w-full items-center justify-between gap-1 rounded-sm py-1.5 pr-1.5 text-[13px] transition-colors',
              isActive
                ? 'bg-accent-soft font-medium text-accent-brand'
                : 'text-muted-foreground hover:bg-hover hover:text-foreground',
            )}
            style={{ paddingLeft: `${10 + depth * 14}px` }}
          >
            <button
              type="button"
              className="flex min-w-0 flex-1 items-center gap-1.5 border-none bg-transparent p-0 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
              onClick={() => {
                if (node.isDir) {
                  setExpanded((prev) => !prev);
                } else {
                  onSelectFile(node.path);
                }
              }}
            >
              {node.isDir ? (
                expanded ? (
                  <ChevronDown className="size-3.5 shrink-0" />
                ) : (
                  <ChevronRight className="size-3.5 shrink-0" />
                )
              ) : null}
              {node.isDir ? (
                <Folder className="size-3.5 shrink-0" />
              ) : (
                <FileText className="size-3.5 shrink-0" />
              )}
              <span className="truncate">{node.name}</span>
            </button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label={i18n.moreActions}
                  title={i18n.moreActions}
                  className="inline-flex size-[22px] shrink-0 items-center justify-center rounded-[6px] border-none bg-transparent text-text-muted opacity-0 outline-none transition-[opacity,background-color,color] duration-150 hover:bg-active hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring/40 group-hover:opacity-100 group-focus-within:opacity-100 data-[state=open]:opacity-100"
                  onClick={(event) => event.stopPropagation()}
                >
                  <MoreHorizontal className="size-3.5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {menuActions.map(({ key, label, icon: Icon, variant, onSelect }) => (
                  <Fragment key={key}>
                    {key === 'delete' && <DropdownMenuSeparator />}
                    <DropdownMenuItem
                      variant={variant}
                      onSelect={() => runAfterMenuClose(onSelect)}
                    >
                      <Icon />
                      <span>{label}</span>
                    </DropdownMenuItem>
                  </Fragment>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </ContextMenuTrigger>

        <ContextMenuContent>
          {menuActions.map(({ key, label, icon: Icon, variant, onSelect }) => (
            <Fragment key={key}>
              {key === 'delete' && <ContextMenuSeparator />}
              <ContextMenuItem
                variant={variant}
                onSelect={() => runAfterMenuClose(onSelect)}
              >
                <Icon />
                <span>{label}</span>
              </ContextMenuItem>
            </Fragment>
          ))}
        </ContextMenuContent>
      </ContextMenu>

      {node.isDir &&
        expanded &&
        node.children.map((child) => (
          <TreeNodeRow
            key={child.path}
            node={child}
            depth={depth + 1}
            activeDocPath={activeDocPath}
            onSelectFile={onSelectFile}
            onCreateFile={onCreateFile}
            onCreateFolder={onCreateFolder}
            onRenameEntry={onRenameEntry}
            onDeleteEntry={onDeleteEntry}
          />
        ))}
    </div>
  );
}

/** 桌面端可折叠工作区托盘侧边栏（宽屏两层 48px+44px 齐平浮页，窄窗可切换为左侧浮层抽屉） */
export function SidebarTree({
  collapsed,
  overlay = false,
  onCloseOverlay,
  activeTab,
  hasActiveDoc,
  docSessionKey,
  headings,
  activeTabId,
  workspaceRoot,
  fileTree,
  activeDocPath,
  recentWorkspaces,
  recentFiles,
  onSelectTab,
  onSelectHeading,
  onSelectFile,
  onSelectRecentWorkspace,
  onOpenFolder,
  onCreateFile,
  onCreateFolder,
  onRenameEntry,
  onDeleteEntry,
}: SidebarTreeProps) {
  const i18n = useI18n();
  const rootName =
    workspaceRoot?.split(/[\\/]/).filter(Boolean).pop() ||
    i18n.sidebarRecentTitle;

  const closeOverlay = () => {
    if (overlay) {
      onCloseOverlay?.();
    }
  };

  /** 浮层模式下先关闭抽屉再延迟一帧开启弹窗，规避 Radix 嵌套 Overlay 锁定残留 */
  const runOverlayModalAction = (action: () => void) => {
    if (!overlay) {
      action();
      return;
    }
    onCloseOverlay?.();
    window.setTimeout(action, 0);
  };

  const handleSelectFile = (path: string) => {
    closeOverlay();
    onSelectFile(path);
  };

  const handleSelectHeading = (heading: OutlineHeading) => {
    closeOverlay();
    onSelectHeading(heading);
  };

  const handleSelectRecentWorkspace = (path: string) => {
    closeOverlay();
    onSelectRecentWorkspace(path);
  };

  const handleOpenFolder = () => {
    closeOverlay();
    onOpenFolder();
  };

  const handleCreateFile = (parentDir: string) => {
    runOverlayModalAction(() => onCreateFile(parentDir));
  };

  const handleCreateFolder = (parentDir: string) => {
    runOverlayModalAction(() => onCreateFolder(parentDir));
  };

  const handleRenameEntry = (node: WorkspaceNode) => {
    runOverlayModalAction(() => onRenameEntry(node));
  };

  const handleDeleteEntry = (node: WorkspaceNode) => {
    runOverlayModalAction(() => onDeleteEntry(node));
  };

  const sidebarContent = (
    <>
      {/* 第一层 48px：对齐右侧 10px 顶距 + 38px 标签栏 */}
      <div className="flex h-[48px] shrink-0 select-none items-end px-3 pb-[6px]">
        <div
          className="grid h-[28px] w-full grid-cols-2 items-center rounded-sm bg-segmented-track p-[2px]"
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
            variant={overlay ? 'drawer' : 'sidebar'}
            headings={headings}
            activeTabId={activeTabId}
            onSelectHeading={handleSelectHeading}
          />
        </div>
      ) : (
        <>
          {/* 第二层 44px：对齐右侧 44px 浮页顶栏底线 */}
          <div className="mx-3 flex h-[44px] shrink-0 items-center justify-between gap-1.5 border-b border-border/80 px-1">
            <span
              className="truncate text-xs font-medium text-text-muted"
              title={workspaceRoot || undefined}
            >
              {rootName}
            </span>
            {workspaceRoot ? (
              <div className="flex items-center gap-0.5">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => handleCreateFile(workspaceRoot)}
                      aria-label={i18n.newNote}
                    >
                      <FilePlus2 className="size-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{i18n.newNote}</TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => handleCreateFolder(workspaceRoot)}
                      aria-label={i18n.newFolder}
                    >
                      <FolderPlus className="size-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{i18n.newFolder}</TooltipContent>
                </Tooltip>
              </div>
            ) : (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    onClick={handleOpenFolder}
                    aria-label={i18n.openFolder}
                  >
                    <FolderOpen className="size-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{i18n.openFolder}</TooltipContent>
              </Tooltip>
            )}
          </div>

          <div className="flex-1 overflow-y-auto px-2.5 pt-2 pb-4">
            {workspaceRoot ? (
              <div className="flex flex-col gap-0.5">
                {fileTree.map((node) => (
                  <TreeNodeRow
                    key={node.path}
                    node={node}
                    depth={0}
                    activeDocPath={activeDocPath}
                    onSelectFile={handleSelectFile}
                    onCreateFile={handleCreateFile}
                    onCreateFolder={handleCreateFolder}
                    onRenameEntry={handleRenameEntry}
                    onDeleteEntry={handleDeleteEntry}
                  />
                ))}
              </div>
            ) : (
              <div className="mt-0 flex flex-col gap-0.5 px-0.5">
                {recentWorkspaces.length > 0 && (
                  <>
                    <div className="px-2.5 pt-1 pb-1 text-[11.5px] font-medium text-text-muted">
                      {i18n.recentWorkspaces}
                    </div>
                    {recentWorkspaces.map((item) => (
                      <button
                        key={item.path}
                        type="button"
                        className="flex w-full items-center gap-1.5 rounded-sm border-none bg-transparent px-2.5 py-1.5 text-left text-[13px] text-muted-foreground outline-none transition-colors hover:bg-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40"
                        onClick={() => handleSelectRecentWorkspace(item.path)}
                        title={item.path}
                      >
                        <Folder className="size-3.5 shrink-0" />
                        <span className="truncate">{item.name}</span>
                      </button>
                    ))}
                  </>
                )}

                {recentFiles.length > 0 && (
                  <>
                    <div
                      className={cn(
                        'px-2.5 pb-1 text-[11.5px] font-medium text-text-muted',
                        recentWorkspaces.length > 0 ? 'mt-2 pt-2' : 'pt-1',
                      )}
                    >
                      {i18n.recentFiles}
                    </div>
                    {recentFiles.map((item) => (
                      <button
                        key={item.path}
                        type="button"
                        className="flex w-full items-center gap-1.5 rounded-sm border-none bg-transparent px-2.5 py-1.5 text-left text-[13px] text-muted-foreground outline-none transition-colors hover:bg-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40"
                        onClick={() => handleSelectFile(item.path)}
                        title={item.path}
                      >
                        <FileText className="size-3.5 shrink-0" />
                        <span className="truncate">{item.name}</span>
                      </button>
                    ))}
                  </>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </>
  );

  if (overlay) {
    return (
      <Sheet
        open={!collapsed}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) onCloseOverlay?.();
        }}
      >
        <SheetContent
          side="left"
          className="w-[min(82vw,280px)]"
          aria-describedby={undefined}
        >
          <SheetTitle className="sr-only">
            {activeTab === 'outline'
              ? i18n.sidebarTabOutline
              : i18n.workspaceTitle}
          </SheetTitle>
          {sidebarContent}
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <aside
      className={cn(
        'flex w-[256px] shrink-0 flex-col bg-tray transition-[margin-left,opacity] duration-200 ease-out',
        collapsed && 'pointer-events-none -ml-[256px] opacity-0',
      )}
    >
      {sidebarContent}
    </aside>
  );
}
