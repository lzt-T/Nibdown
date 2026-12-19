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
import type { RecentItem } from '@/types/preferences';
import type { WorkspaceNode } from '@/types/workspace';

interface SidebarTreeProps {
  collapsed: boolean;
  workspaceRoot: string | null;
  fileTree: WorkspaceNode[];
  activeDocPath: string | null;
  recentWorkspaces: RecentItem[];
  recentFiles: RecentItem[];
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
              'group flex w-full items-center justify-between gap-1 rounded-sm py-1 pr-1.5 text-[13px] transition-colors',
              isActive
                ? 'bg-accent-soft font-medium text-accent-brand'
                : 'text-muted-foreground hover:bg-hover hover:text-foreground',
            )}
            style={{ paddingLeft: `${8 + depth * 14}px` }}
          >
            <button
              type="button"
              className="flex min-w-0 flex-1 items-center gap-1.5 border-none bg-transparent p-0 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
                  className="inline-flex size-[22px] shrink-0 items-center justify-center rounded-[4px] border-none bg-transparent text-text-muted opacity-0 outline-none transition-[opacity,background-color,color] duration-150 hover:bg-active hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring group-hover:opacity-100 group-focus-within:opacity-100 data-[state=open]:opacity-100"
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

/** 桌面端可折叠工作区侧边栏（含右键/更多菜单目录树与最近历史） */
export function SidebarTree({
  collapsed,
  workspaceRoot,
  fileTree,
  activeDocPath,
  recentWorkspaces,
  recentFiles,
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
        'flex w-[260px] shrink-0 flex-col border-r border-border bg-surface transition-[margin-left,opacity] duration-200 ease-out',
        collapsed && 'pointer-events-none -ml-[260px] opacity-0',
      )}
    >
      <div className="flex items-center justify-between gap-1.5 px-3 pt-2.5 pb-2">
        <span
          className="truncate text-xs font-semibold text-muted-foreground"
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

      <div className="flex-1 overflow-y-auto px-2 pt-1 pb-4">
        {workspaceRoot ? (
          fileTree.map((node) => (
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
          ))
        ) : (
          <div className="mt-3 px-1">
            {recentWorkspaces.length > 0 && (
              <>
                <div className="px-2 pt-1.5 pb-1 text-[11.5px] font-semibold text-text-muted">
                  {i18n.recentWorkspaces}
                </div>
                {recentWorkspaces.map((item) => (
                  <button
                    key={item.path}
                    type="button"
                    className="flex w-full items-center gap-1.5 rounded-sm border-none bg-transparent px-2 py-1.5 text-left text-[13px] text-muted-foreground outline-none transition-colors hover:bg-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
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
                <div className="mt-2 px-2 pt-1.5 pb-1 text-[11.5px] font-semibold text-text-muted">
                  {i18n.recentFiles}
                </div>
                {recentFiles.map((item) => (
                  <button
                    key={item.path}
                    type="button"
                    className="flex w-full items-center gap-1.5 rounded-sm border-none bg-transparent px-2 py-1.5 text-left text-[13px] text-muted-foreground outline-none transition-colors hover:bg-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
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
    </aside>
  );
}
