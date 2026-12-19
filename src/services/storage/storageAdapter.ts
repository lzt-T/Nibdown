import type { DocumentPayload, SavedImageAsset } from '@/types/document';
import type {
  AppEnvironment,
  MobileWorkspaceInit,
  WorkspaceNode,
} from '@/types/workspace';

/** 统一结构化后端错误 */
export interface StorageServiceError extends Error {
  code: string;
}

/** 桌面端与移动端共用的存储服务接口 */
export interface StorageAdapter {
  getAppEnvironment(): Promise<AppEnvironment>;
  initMobileWorkspace(): Promise<MobileWorkspaceInit>;
  pickWorkspaceFolder(): Promise<string | null>;
  pickMarkdownFile(): Promise<string | null>;
  pickSaveMarkdownPath(defaultName?: string): Promise<string | null>;
  openWorkspace(rootPath: string): Promise<WorkspaceNode[]>;
  listWorkspaceTree(rootPath: string): Promise<WorkspaceNode[]>;
  readDocument(path: string): Promise<DocumentPayload>;
  saveDocument(path: string, content: string): Promise<string>;
  saveDocumentAs(path: string, content: string): Promise<DocumentPayload>;
  createFile(parentDir: string, name: string): Promise<string>;
  createFolder(parentDir: string, name: string): Promise<string>;
  renameEntry(targetPath: string, newName: string): Promise<string>;
  deleteEntry(targetPath: string): Promise<void>;
  saveLocalImage(
    docPath: string,
    fileName: string,
    bytes: Uint8Array,
  ): Promise<SavedImageAsset>;
  importExternalMarkdown(): Promise<DocumentPayload | null>;
  exportMarkdownToSystem(suggestedName: string, content: string): Promise<boolean>;
  filterExistingPaths(paths: string[]): Promise<string[]>;
  takePendingOpenFile(): Promise<string | null>;
  consumePendingExternalOpen(): Promise<DocumentPayload | null>;
}
