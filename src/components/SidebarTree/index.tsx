import { Fragment, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FilePlus2,
  FileText,
  Folder,
  FolderPlus,
  MoreHorizontal,
  Pencil,
  Trash2,
} from 'lucide-react';
import { BrandMark } from '@/components/BrandMark';
import { DocumentOutline } from '@/components/DocumentOutline';
import { Button } from '@/components/ui/button';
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
  activeTab: SidebarTab;
  hasActiveDoc: boolean;
  docSessionKey: string | number;
  headings: OutlineHeading[];
  activeHeadingIndex: number | null;
  workspaceRoot: string | null;
  fileTree: WorkspaceNode[];
  activeDocPath: string | null;
  recentWorkspaces: RecentItem[];
  recentFiles: RecentItem[];
  onSelectTab: (tab: SidebarTab) => void;
  onSelectHeading: (heading: OutlineHeading) => void;
  onSelectFile: (path: string) => void;
  onSelectRecentWorkspace: (path: string) => void;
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

/** 桌面端可折叠工作区托盘侧边栏（柔和天蓝选中胶囊，无虚设搜索框） */
export function SidebarTree({
  collapsed,
  activeTab,
  hasActiveDoc,
  docSessionKey,
  headings,
  activeHeadingIndex,
  workspaceRoot,
  fileTree,
  activeDocPath,
  recentWorkspaces,
  recentFiles,
  onSelectTab,
  onSelectHeading,
  onSelectFile,
  onSelectRecentWorkspace,
  onCreateFile,
  onCreateFolder,
  onRenameEntry,
  onDeleteEntry,
}: SidebarTreeProps) {
  const i18n = useI18n();
  const rootName =
    workspaceRoot?.split(/[\\/]/).filter(Boolean).pop() || i18n.workspaceTitle;

  return (
    <aside
      className={cn(
        'flex w-[256px] shrink-0 flex-col bg-tray transition-[margin-left,opacity] duration-200 ease-out',
        collapsed && 'pointer-events-none -ml-[256px] opacity-0',
      )}
    >
      <div className="flex select-none items-center gap-2 px-4 pt-4 pb-2.5">
        <BrandMark className="size-5 shrink-0" />
        <span className="text-[14px] font-semibold tracking-tight text-foreground">
          {i18n.appName}
        </span>
      </div>

      <div className="mx-2.5 mb-2">
        <div
          className="grid grid-cols-2 items-center rounded-full border border-border bg-segmented-track p-0.5"
          role="tablist"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'files'}
            className={cn(
              'whitespace-nowrap rounded-full border px-2.5 py-1 text-xs outline-none transition-[background-color,color,border-color,box-shadow] duration-150 focus-visible:ring-2 focus-visible:ring-ring/40',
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
              'whitespace-nowrap rounded-full border px-2.5 py-1 text-xs outline-none transition-[background-color,color,border-color,box-shadow] duration-150 focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-45',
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
        <div className="flex-1 overflow-y-auto px-2.5 pt-1 pb-4">
          <DocumentOutline
            key={docSessionKey}
            headings={headings}
            activeIndex={activeHeadingIndex}
            onSelectHeading={onSelectHeading}
          />
        </div>
      ) : (
        <>
          <div className="mx-2.5 flex items-center justify-between gap-1.5 border-b border-border/70 px-1.5 pt-1 pb-2">
            <span
              className="truncate text-xs font-medium text-text-muted"
              title={workspaceRoot || undefined}
            >
              {rootName}
            </span>
            {workspaceRoot && (
              <div className="flex items-center gap-0.5">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => onCreateFile(workspaceRoot)}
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
                      onClick={() => onCreateFolder(workspaceRoot)}
                      aria-label={i18n.newFolder}
                    >
                      <FolderPlus className="size-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{i18n.newFolder}</TooltipContent>
                </Tooltip>
              </div>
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
                    onSelectFile={onSelectFile}
                    onCreateFile={onCreateFile}
                    onCreateFolder={onCreateFolder}
                    onRenameEntry={onRenameEntry}
                    onDeleteEntry={onDeleteEntry}
                  />
                ))}
              </div>
            ) : (
              <div className="mt-1 flex flex-col gap-0.5 px-0.5">
                {recentWorkspaces.length > 0 && (
                  <>
                    <div className="px-2.5 pt-2 pb-1 text-[11.5px] font-medium text-text-muted">
                      {i18n.recentWorkspaces}
                    </div>
                    {recentWorkspaces.map((item) => (
                      <button
                        key={item.path}
                        type="button"
                        className="flex w-full items-center gap-1.5 rounded-sm border-none bg-transparent px-2.5 py-1.5 text-left text-[13px] text-muted-foreground outline-none transition-colors hover:bg-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40"
                        onClick={() => onSelectRecentWorkspace(item.path)}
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
                    <div className="mt-2 px-2.5 pt-2 pb-1 text-[11.5px] font-medium text-text-muted">
                      {i18n.recentFiles}
                    </div>
                    {recentFiles.map((item) => (
                      <button
                        key={item.path}
                        type="button"
                        className="flex w-full items-center gap-1.5 rounded-sm border-none bg-transparent px-2.5 py-1.5 text-left text-[13px] text-muted-foreground outline-none transition-colors hover:bg-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40"
                        onClick={() => onSelectFile(item.path)}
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
    </aside>
  );
}
