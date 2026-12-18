import { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FilePlus2,
  FileText,
  Folder,
  FolderPlus,
  Pencil,
  Trash2,
} from 'lucide-react';
import { useI18n } from '@/i18n/useI18n';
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
  onRenameEntry: (node: WorkspaceNode) => void;
  onDeleteEntry: (node: WorkspaceNode) => void;
}

function TreeNodeRow({
  node,
  depth,
  activeDocPath,
  onSelectFile,
  onCreateFile,
  onRenameEntry,
  onDeleteEntry,
}: TreeNodeRowProps) {
  const i18n = useI18n();
  const [expanded, setExpanded] = useState(true);
  const isActive = !node.isDir && activeDocPath === node.path;

  return (
    <div>
      <div
        className={`nb-tree-row ${isActive ? 'is-active' : ''}`}
        style={{ paddingLeft: `${8 + depth * 14}px` }}
      >
        <button
          type="button"
          className="nb-tree-main"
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
              <ChevronDown size={14} />
            ) : (
              <ChevronRight size={14} />
            )
          ) : null}
          {node.isDir ? <Folder size={14} /> : <FileText size={14} />}
          <span className="nb-tree-label">{node.name}</span>
        </button>

        <div className="nb-tree-actions">
          {node.isDir && (
            <button
              type="button"
              className="nb-tree-mini-btn"
              onClick={() => onCreateFile(node.path)}
              title={i18n.newNote}
              aria-label={i18n.newNote}
            >
              <FilePlus2 size={12} />
            </button>
          )}
          <button
            type="button"
            className="nb-tree-mini-btn"
            onClick={() => onRenameEntry(node)}
            title={i18n.rename}
            aria-label={i18n.rename}
          >
            <Pencil size={12} />
          </button>
          <button
            type="button"
            className="nb-tree-mini-btn"
            onClick={() => onDeleteEntry(node)}
            title={i18n.delete}
            aria-label={i18n.delete}
          >
            <Trash2 size={12} />
          </button>
        </div>
      </div>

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
            onRenameEntry={onRenameEntry}
            onDeleteEntry={onDeleteEntry}
          />
        ))}
    </div>
  );
}

/** 桌面端可折叠工作区侧边栏（含目录树与最近历史） */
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
    <aside className={`nb-sidebar ${collapsed ? 'is-collapsed' : ''}`}>
      <div className="nb-sidebar-header">
        <span className="nb-sidebar-title" title={workspaceRoot || undefined}>
          {rootName}
        </span>
        {workspaceRoot && (
          <div className="nb-topbar-group">
            <button
              type="button"
              className="nb-tree-mini-btn"
              onClick={() => onCreateFile(workspaceRoot)}
              title={i18n.newNote}
              aria-label={i18n.newNote}
            >
              <FilePlus2 size={14} />
            </button>
            <button
              type="button"
              className="nb-tree-mini-btn"
              onClick={() => onCreateFolder(workspaceRoot)}
              title={i18n.newFolder}
              aria-label={i18n.newFolder}
            >
              <FolderPlus size={14} />
            </button>
          </div>
        )}
      </div>

      <div className="nb-tree-scroll">
        {workspaceRoot ? (
          fileTree.map((node) => (
            <TreeNodeRow
              key={node.path}
              node={node}
              depth={0}
              activeDocPath={activeDocPath}
              onSelectFile={onSelectFile}
              onCreateFile={onCreateFile}
              onRenameEntry={onRenameEntry}
              onDeleteEntry={onDeleteEntry}
            />
          ))
        ) : (
          <div className="nb-recent-section">
            {recentWorkspaces.length > 0 && (
              <>
                <div className="nb-recent-heading">{i18n.recentWorkspaces}</div>
                {recentWorkspaces.map((item) => (
                  <button
                    key={item.path}
                    type="button"
                    className="nb-tree-row nb-tree-main"
                    onClick={() => onSelectRecentWorkspace(item.path)}
                    title={item.path}
                  >
                    <Folder size={14} />
                    <span className="nb-tree-label">{item.name}</span>
                  </button>
                ))}
              </>
            )}

            {recentFiles.length > 0 && (
              <>
                <div className="nb-recent-heading">{i18n.recentFiles}</div>
                {recentFiles.map((item) => (
                  <button
                    key={item.path}
                    type="button"
                    className="nb-tree-row nb-tree-main"
                    onClick={() => onSelectFile(item.path)}
                    title={item.path}
                  >
                    <FileText size={14} />
                    <span className="nb-tree-label">{item.name}</span>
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
