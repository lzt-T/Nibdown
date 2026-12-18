import {
  Download,
  FilePlus2,
  FileText,
  Pencil,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useI18n } from '@/i18n/useI18n';
import type { WorkspaceNode } from '@/types/workspace';

interface MobileDrawerProps {
  open: boolean;
  workspaceRoot: string | null;
  fileTree: WorkspaceNode[];
  activeDocPath: string | null;
  hasActiveDoc: boolean;
  onClose: () => void;
  onSelectFile: (path: string) => void;
  onCreateNote: (parentDir: string) => void;
  onRenameEntry: (node: WorkspaceNode) => void;
  onDeleteEntry: (node: WorkspaceNode) => void;
  onImportNote: () => void;
  onExportNote: () => void;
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

/** 移动端滑出式笔记列表抽屉（适配安全区与系统导入/导出） */
export function MobileDrawer({
  open,
  workspaceRoot,
  fileTree,
  activeDocPath,
  hasActiveDoc,
  onClose,
  onSelectFile,
  onCreateNote,
  onRenameEntry,
  onDeleteEntry,
  onImportNote,
  onExportNote,
}: MobileDrawerProps) {
  const i18n = useI18n();
  if (!open) return null;

  const flatFiles = flattenMarkdownNodes(fileTree);

  return (
    <div
      className="nb-drawer-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside className="nb-drawer-panel" role="dialog" aria-modal="true">
        <div className="nb-sidebar-header">
          <span className="nb-sidebar-title">{i18n.mobileNotesTitle}</span>
          <div className="nb-topbar-group">
            {workspaceRoot && (
              <button
                type="button"
                className="nb-icon-btn"
                onClick={() => onCreateNote(workspaceRoot)}
                title={i18n.newNote}
                aria-label={i18n.newNote}
              >
                <FilePlus2 size={16} />
              </button>
            )}
            <button
              type="button"
              className="nb-icon-btn"
              onClick={onClose}
              aria-label={i18n.cancel}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="nb-sidebar-header" style={{ paddingTop: 0 }}>
          <button
            type="button"
            className="nb-text-btn"
            style={{ flex: 1 }}
            onClick={() => {
              onClose();
              onImportNote();
            }}
          >
            <Download size={14} />
            <span>{i18n.importNote}</span>
          </button>
          <button
            type="button"
            className="nb-text-btn"
            style={{ flex: 1 }}
            disabled={!hasActiveDoc}
            onClick={() => {
              onClose();
              onExportNote();
            }}
          >
            <Upload size={14} />
            <span>{i18n.exportNote}</span>
          </button>
        </div>

        <div className="nb-tree-scroll">
          {flatFiles.map((node) => (
            <div
              key={node.path}
              className={`nb-tree-row ${activeDocPath === node.path ? 'is-active' : ''}`}
            >
              <button
                type="button"
                className="nb-tree-main"
                onClick={() => {
                  onClose();
                  onSelectFile(node.path);
                }}
              >
                <FileText size={15} />
                <span className="nb-tree-label">{node.name}</span>
              </button>
              <div className="nb-tree-actions" style={{ opacity: 1 }}>
                <button
                  type="button"
                  className="nb-tree-mini-btn"
                  onClick={() => onRenameEntry(node)}
                  aria-label={i18n.rename}
                >
                  <Pencil size={13} />
                </button>
                <button
                  type="button"
                  className="nb-tree-mini-btn"
                  onClick={() => onDeleteEntry(node)}
                  aria-label={i18n.delete}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}
