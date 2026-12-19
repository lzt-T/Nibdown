import { create } from 'zustand';
import type {
  DocumentPayload,
  DocumentSaveStatus,
  EditorMode,
} from '@/types/document';

interface ActiveDocumentMeta {
  path: string | null;
  name: string;
  parentDir: string;
  readOnly: boolean;
}

/** 异步保存完成写回时的会话与路径一致性校验参数 */
export interface MarkSavedGuard {
  expectedSessionKey?: number;
  expectedPath?: string | null;
}

interface DocumentState {
  activeDoc: ActiveDocumentMeta | null;
  editorMode: EditorMode;
  savedMarkdown: string;
  currentMarkdown: string;
  isDirty: boolean;
  saveStatus: DocumentSaveStatus;
  saveError: string | null;
  docSessionKey: number;
  openDocument: (payload: DocumentPayload) => void;
  openUntitled: (name: string) => void;
  updateContent: (nextPortableMarkdown: string) => void;
  setEditorMode: (mode: EditorMode) => void;
  toggleEditorMode: () => void;
  setSaveStatus: (status: DocumentSaveStatus, error?: string | null) => void;
  markSaved: (
    savedContent: string,
    nextMeta?: Partial<ActiveDocumentMeta>,
    guard?: MarkSavedGuard,
  ) => void;
  updateActivePath: (nextPath: string, nextName: string, nextParentDir: string) => void;
  clearDocument: () => void;
}

/** 活动文档内容、编辑器模式与脏状态 Store */
export const useDocumentStore = create<DocumentState>((set, get) => ({
  activeDoc: null,
  editorMode: 'wysiwyg',
  savedMarkdown: '',
  currentMarkdown: '',
  isDirty: false,
  saveStatus: 'idle',
  saveError: null,
  docSessionKey: 0,

  openDocument(payload) {
    set((state) => ({
      activeDoc: {
        path: payload.path,
        name: payload.name,
        parentDir: payload.parentDir,
        readOnly: payload.readOnly,
      },
      savedMarkdown: payload.content,
      currentMarkdown: payload.content,
      isDirty: false,
      saveStatus: 'idle',
      saveError: null,
      docSessionKey: state.docSessionKey + 1,
    }));
  },

  openUntitled(name) {
    set((state) => ({
      activeDoc: {
        path: null,
        name,
        parentDir: '',
        readOnly: false,
      },
      savedMarkdown: '',
      currentMarkdown: '',
      isDirty: false,
      saveStatus: 'idle',
      saveError: null,
      docSessionKey: state.docSessionKey + 1,
    }));
  },

  updateContent(nextPortableMarkdown) {
    const { savedMarkdown, activeDoc, saveStatus, saveError } = get();
    if (!activeDoc || activeDoc.readOnly) return;
    const isDirty = nextPortableMarkdown !== savedMarkdown;
    // 用户在错误态或已保存态继续编辑时复位为 idle，允许后续防抖重新触发自动保存
    const shouldResetStatus =
      saveStatus === 'error' || (isDirty && saveStatus === 'saved');
    set({
      currentMarkdown: nextPortableMarkdown,
      isDirty,
      saveStatus: shouldResetStatus ? 'idle' : saveStatus,
      saveError: shouldResetStatus || !isDirty ? null : saveError,
    });
  },

  setEditorMode(editorMode) {
    set({ editorMode });
  },

  toggleEditorMode() {
    set((state) => ({
      editorMode: state.editorMode === 'wysiwyg' ? 'source' : 'wysiwyg',
    }));
  },

  setSaveStatus(saveStatus, error = null) {
    set({ saveStatus, saveError: error });
  },

  markSaved(savedContent, nextMeta, guard) {
    set((state) => {
      if (
        guard?.expectedSessionKey !== undefined &&
        state.docSessionKey !== guard.expectedSessionKey
      ) {
        return state;
      }
      if (
        guard?.expectedPath !== undefined &&
        (state.activeDoc?.path ?? null) !== guard.expectedPath
      ) {
        return state;
      }
      // 保留 currentMarkdown 不变，防止异步落盘期间用户输入的新内容被旧快照覆盖
      const stillDirty = state.currentMarkdown !== savedContent;
      return {
        activeDoc: state.activeDoc
          ? { ...state.activeDoc, ...nextMeta }
          : state.activeDoc,
        savedMarkdown: savedContent,
        isDirty: stillDirty,
        saveStatus: stillDirty ? 'idle' : 'saved',
        saveError: null,
      };
    });
  },

  updateActivePath(nextPath, nextName, nextParentDir) {
    set((state) => ({
      activeDoc: state.activeDoc
        ? {
            ...state.activeDoc,
            path: nextPath,
            name: nextName,
            parentDir: nextParentDir,
          }
        : null,
    }));
  },

  clearDocument() {
    set((state) => ({
      activeDoc: null,
      savedMarkdown: '',
      currentMarkdown: '',
      isDirty: false,
      saveStatus: 'idle',
      saveError: null,
      docSessionKey: state.docSessionKey + 1,
    }));
  },
}));
