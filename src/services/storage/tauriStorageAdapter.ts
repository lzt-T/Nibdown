import { invoke } from '@tauri-apps/api/core';
import { open, save } from '@tauri-apps/plugin-dialog';
import { readTextFile, writeTextFile } from '@tauri-apps/plugin-fs';
import type { DocumentPayload, SavedImageAsset } from '@/types/document';
import type {
  StorageAdapter,
  StorageServiceError,
} from '@/services/storage/storageAdapter';
import type {
  AppEnvironment,
  MobileWorkspaceInit,
  WorkspaceNode,
} from '@/types/workspace';

/** 将 Rust 返回或运行时异常归一化为带 `code` 字段的 Error */
export function normalizeStorageError(err: unknown): StorageServiceError {
  if (err && typeof err === 'object' && 'code' in err && 'message' in err) {
    const record = err as { code: unknown; message: unknown };
    const wrapped = new Error(String(record.message)) as StorageServiceError;
    wrapped.code = String(record.code);
    return wrapped;
  }
  const message = err instanceof Error ? err.message : String(err);
  const wrapped = new Error(message) as StorageServiceError;
  wrapped.code = 'UNKNOWN_ERROR';
  return wrapped;
}

async function invokeSafe<T>(
  command: string,
  args?: Record<string, unknown>,
): Promise<T> {
  try {
    return await invoke<T>(command, args);
  } catch (err) {
    throw normalizeStorageError(err);
  }
}

/** 从文件路径或 content URI 提取合理文件名 */
function extractFileNameFromPath(targetPath: string): string {
  const clean = targetPath.split(/[\\/]/).pop() || 'imported.md';
  return clean.toLowerCase().endsWith('.md') ||
    clean.toLowerCase().endsWith('.markdown')
    ? clean
    : `${clean}.md`;
}

/** 基于 Tauri 2.0 命令与官方插件实现的统一存储适配器 */
export const tauriStorageAdapter: StorageAdapter = {
  getAppEnvironment() {
    return invokeSafe<AppEnvironment>('get_app_environment');
  },

  initMobileWorkspace() {
    return invokeSafe<MobileWorkspaceInit>('init_mobile_workspace');
  },

  async pickWorkspaceFolder() {
    const selected = await open({
      directory: true,
      multiple: false,
    });
    return typeof selected === 'string' ? selected : null;
  },

  async pickMarkdownFile() {
    const selected = await open({
      directory: false,
      multiple: false,
      filters: [{ name: 'Markdown', extensions: ['md', 'markdown'] }],
    });
    return typeof selected === 'string' ? selected : null;
  },

  async pickSaveMarkdownPath(defaultName = 'Untitled.md') {
    const selected = await save({
      defaultPath: defaultName,
      filters: [{ name: 'Markdown', extensions: ['md', 'markdown'] }],
    });
    return typeof selected === 'string' ? selected : null;
  },

  openWorkspace(rootPath) {
    return invokeSafe<WorkspaceNode[]>('open_workspace', { rootPath });
  },

  listWorkspaceTree(rootPath) {
    return invokeSafe<WorkspaceNode[]>('list_workspace_tree', { rootPath });
  },

  readDocument(path) {
    return invokeSafe<DocumentPayload>('read_document', { path });
  },

  saveDocument(path, content) {
    return invokeSafe<string>('save_document', { path, content });
  },

  saveDocumentAs(path, content) {
    return invokeSafe<DocumentPayload>('save_document_as', { path, content });
  },

  createFile(parentDir, name) {
    return invokeSafe<string>('create_file', { parentDir, name });
  },

  createFolder(parentDir, name) {
    return invokeSafe<string>('create_folder', { parentDir, name });
  },

  renameEntry(targetPath, newName) {
    return invokeSafe<string>('rename_entry', { targetPath, newName });
  },

  deleteEntry(targetPath) {
    return invokeSafe<void>('delete_entry', { targetPath });
  },

  saveLocalImage(docPath, fileName, bytes) {
    return invokeSafe<SavedImageAsset>('save_local_image', {
      docPath,
      fileName,
      bytes: Array.from(bytes),
    });
  },

  async importExternalMarkdown() {
    const selected = await open({
      directory: false,
      multiple: false,
      filters: [{ name: 'Markdown', extensions: ['md', 'markdown', 'txt'] }],
    });
    if (typeof selected !== 'string') {
      return null;
    }
    try {
      const content = await readTextFile(selected);
      const suggestedName = extractFileNameFromPath(selected);
      return await invokeSafe<DocumentPayload>('import_markdown_to_mobile_root', {
        suggestedName,
        content,
      });
    } catch (err) {
      throw normalizeStorageError(err);
    }
  },

  async exportMarkdownToSystem(suggestedName, content) {
    const target = await save({
      defaultPath: suggestedName,
      filters: [{ name: 'Markdown', extensions: ['md'] }],
    });
    if (typeof target !== 'string') {
      return false;
    }
    try {
      await writeTextFile(target, content);
      return true;
    } catch (err) {
      throw normalizeStorageError(err);
    }
  },

  filterExistingPaths(paths) {
    return invokeSafe<string[]>('filter_existing_paths', { paths });
  },

  takePendingOpenFile() {
    return invokeSafe<string | null>('take_pending_open_file');
  },

  consumePendingExternalOpen() {
    return invokeSafe<DocumentPayload | null>('consume_pending_external_open');
  },
};
