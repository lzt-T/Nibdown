import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MESSAGES } from '@/i18n/messages';
import {
  ANDROID_EXTERNAL_FILE_EVENT,
  useMobileExternalOpen,
  type UseMobileExternalOpenOptions,
} from '@/pages/editor-workspace/hooks/useMobileExternalOpen';
import { translateStorageError } from '@/pages/editor-workspace/hooks/useWorkspaceActions';
import { selectActiveTab, useDocumentStore } from '@/stores/documentStore';
import type { DocumentPayload } from '@/types/document';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

function createDoc(name: string, content: string, path = `/data/notes/${name}`): DocumentPayload {
  return {
    path,
    name,
    parentDir: '/data/notes',
    content,
    readOnly: false,
  };
}

function mountHook(overrides: Partial<UseMobileExternalOpenOptions> = {}) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root: Root = createRoot(container);

  const options: UseMobileExternalOpenOptions = {
    isMobile: true,
    isBootstrapped: () => true,
    getWorkspaceRoot: () => '/data/notes',
    consumePendingExternalOpen: vi.fn().mockResolvedValue(null),
    refreshTree: vi.fn().mockResolvedValue(undefined),
    prepareDepartingTab: vi.fn().mockResolvedValue(undefined),
    switchToTab: vi.fn(async (tabId: string) => {
      useDocumentStore.getState().activateTab(tabId);
    }),
    openDocument: (payload: DocumentPayload) =>
      useDocumentStore.getState().openDocument(payload),
    recordRecentFile: vi.fn(),
    formatStorageError: (err) => translateStorageError(err, MESSAGES['zh-CN']),
    showNotice: vi.fn(),
    ...overrides,
  };

  let consumeExternalFile!: () => Promise<void>;

  function Harness() {
    const result = useMobileExternalOpen(options);
    consumeExternalFile = result.consumeExternalFile;
    return null;
  }

  act(() => {
    root.render(createElement(Harness));
  });

  return {
    options,
    consumeExternalFile: () => consumeExternalFile(),
    unmount: () => {
      act(() => {
        root.unmount();
      });
      container.remove();
    },
  };
}

describe('useMobileExternalOpen', () => {
  beforeEach(() => {
    useDocumentStore.getState().clearDocument();
  });

  afterEach(() => {
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    });
    document.body.innerHTML = '';
  });

  it('refreshes tree, opens new permanent tab, and records recent file on cold open', async () => {
    const doc = createDoc('wechat.md', '# Hello WeChat');
    const mounted = mountHook({
      consumePendingExternalOpen: vi.fn().mockResolvedValue(doc),
    });

    await act(async () => {
      await mounted.consumeExternalFile();
    });

    expect(mounted.options.refreshTree).toHaveBeenCalledWith('/data/notes');
    expect(mounted.options.prepareDepartingTab).toHaveBeenCalledTimes(1);
    expect(mounted.options.recordRecentFile).toHaveBeenCalledWith(doc.path);
    expect(useDocumentStore.getState().tabs).toHaveLength(1);
    expect(selectActiveTab(useDocumentStore.getState())?.path).toBe(doc.path);

    mounted.unmount();
  });

  it('activates existing tab instead of duplicating when same path is opened again', async () => {
    const doc = createDoc('repeat.md', '# Repeat');
    let existingId = '';
    act(() => {
      existingId = useDocumentStore.getState().openDocument(doc);
      useDocumentStore.getState().openDocument(createDoc('other.md', '# Other'));
    });

    const mounted = mountHook({
      consumePendingExternalOpen: vi.fn().mockResolvedValue(doc),
    });

    await act(async () => {
      await mounted.consumeExternalFile();
    });

    expect(useDocumentStore.getState().tabs).toHaveLength(2);
    expect(mounted.options.switchToTab).toHaveBeenCalledWith(existingId);
    expect(mounted.options.prepareDepartingTab).not.toHaveBeenCalled();
    expect(selectActiveTab(useDocumentStore.getState())?.id).toBe(existingId);

    mounted.unmount();
  });

  it('handles warm event and visibility resume without discarding unsaved drafts', async () => {
    let draftId = '';
    act(() => {
      draftId = useDocumentStore.getState().openDocument(createDoc('draft.md', 'initial'));
      useDocumentStore.getState().setEditorMode('source', draftId);
      useDocumentStore.getState().updateContent('unsaved changes', draftId);
    });

    const warmDoc = createDoc('warm.md', '# Warm');
    const resumeDoc = createDoc('resume.md', '# Resume');
    const consumeMock = vi
      .fn<() => Promise<DocumentPayload | null>>()
      .mockResolvedValueOnce(warmDoc)
      .mockResolvedValueOnce(resumeDoc);

    const mounted = mountHook({
      consumePendingExternalOpen: consumeMock,
    });

    await act(async () => {
      window.dispatchEvent(new CustomEvent(ANDROID_EXTERNAL_FILE_EVENT));
      await Promise.resolve();
    });

    expect(selectActiveTab(useDocumentStore.getState())?.path).toBe(warmDoc.path);
    const preservedAfterWarm = useDocumentStore
      .getState()
      .tabs.find((tab) => tab.id === draftId);
    expect(preservedAfterWarm?.currentMarkdown).toBe('unsaved changes');
    expect(preservedAfterWarm?.isDirty).toBe(true);

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    });
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await Promise.resolve();
    });

    expect(selectActiveTab(useDocumentStore.getState())?.path).toBe(resumeDoc.path);
    expect(useDocumentStore.getState().tabs).toHaveLength(3);
    expect(
      useDocumentStore.getState().tabs.find((tab) => tab.id === draftId)?.currentMarkdown,
    ).toBe('unsaved changes');

    mounted.unmount();
  });

  it('translates external file error codes in both locales and reports errors via notice', async () => {
    const err = Object.assign(new Error('raw error'), { code: 'EXTERNAL_FILE_TOO_LARGE' });
    const mounted = mountHook({
      consumePendingExternalOpen: vi.fn().mockRejectedValue(err),
    });

    await act(async () => {
      await mounted.consumeExternalFile();
    });

    expect(mounted.options.showNotice).toHaveBeenCalledWith(
      MESSAGES['zh-CN'].externalFileTooLargeError,
      true,
    );

    expect(
      translateStorageError({ code: 'UNSUPPORTED_EXTERNAL_FILE' }, MESSAGES['zh-CN']),
    ).toBe(MESSAGES['zh-CN'].unsupportedExternalFileError);
    expect(
      translateStorageError({ code: 'UNSUPPORTED_EXTERNAL_FILE' }, MESSAGES['en-US']),
    ).toBe(MESSAGES['en-US'].unsupportedExternalFileError);
    expect(
      translateStorageError({ code: 'EXTERNAL_FILE_TOO_LARGE' }, MESSAGES['en-US']),
    ).toBe(MESSAGES['en-US'].externalFileTooLargeError);
    expect(
      translateStorageError({ code: 'EXTERNAL_FILE_READ_FAILED' }, MESSAGES['zh-CN']),
    ).toBe(MESSAGES['zh-CN'].externalFileReadFailedError);
    expect(
      translateStorageError({ code: 'EXTERNAL_FILE_READ_FAILED' }, MESSAGES['en-US']),
    ).toBe(MESSAGES['en-US'].externalFileReadFailedError);

    mounted.unmount();
  });
});
