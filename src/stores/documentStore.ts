import { create } from 'zustand';
import type { DocumentPayload, EditorMode } from '@/types/document';

interface ActiveDocumentMeta {
  path: string | null;
  name: string;
  parentDir: string;
  readOnly: boolean;
}

interface DocumentState {
  activeDoc: ActiveDocumentMeta | null;
  editorMode: EditorMode;
  savedMarkdown: string;
  currentMarkdown: string;
  isDirty: boolean;
  docSessionKey: number;
  openDocument: (payload: DocumentPayload) => void;
  openUntitled: (name: string) => void;
  updateContent: (nextPortableMarkdown: string) => void;
  setEditorMode: (mode: EditorMode) => void;
  toggleEditorMode: () => void;
  markSaved: (savedContent: string, nextMeta?: Partial<ActiveDocumentMeta>) => void;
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
      docSessionKey: state.docSessionKey + 1,
    }));
  },

  updateContent(nextPortableMarkdown) {
    const { savedMarkdown, activeDoc } = get();
    if (!activeDoc || activeDoc.readOnly) return;
    set({
      currentMarkdown: nextPortableMarkdown,
      isDirty: nextPortableMarkdown !== savedMarkdown,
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

  markSaved(savedContent, nextMeta) {
    set((state) => ({
      activeDoc: state.activeDoc
        ? { ...state.activeDoc, ...nextMeta }
        : state.activeDoc,
      savedMarkdown: savedContent,
      currentMarkdown: savedContent,
      isDirty: false,
    }));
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
      docSessionKey: state.docSessionKey + 1,
    }));
  },
}));
