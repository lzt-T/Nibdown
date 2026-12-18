import { beforeEach, describe, expect, it } from 'vitest';
import { useDocumentStore } from '@/stores/documentStore';
import { usePreferencesStore } from '@/stores/preferencesStore';

describe('documentStore & preferencesStore', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useDocumentStore.getState().clearDocument();
    usePreferencesStore.getState().setTheme('system');
    usePreferencesStore.getState().setLocale('zh-CN');
  });

  it('keeps clean state when toggling between WYSIWYG and source without edits', () => {
    const store = useDocumentStore.getState();
    store.openDocument({
      path: 'D:/Notes/demo.md',
      name: 'demo.md',
      parentDir: 'D:/Notes',
      content: '# Demo\n\n![img](./assets/a.png)\n',
      readOnly: false,
    });

    expect(useDocumentStore.getState().isDirty).toBe(false);
    expect(useDocumentStore.getState().editorMode).toBe('wysiwyg');

    useDocumentStore.getState().toggleEditorMode();
    expect(useDocumentStore.getState().editorMode).toBe('source');
    expect(useDocumentStore.getState().isDirty).toBe(false);

    useDocumentStore.getState().toggleEditorMode();
    expect(useDocumentStore.getState().editorMode).toBe('wysiwyg');
    expect(useDocumentStore.getState().isDirty).toBe(false);
  });

  it('tracks dirty edits and clears dirty flag after markSaved', () => {
    const store = useDocumentStore.getState();
    store.openDocument({
      path: 'D:/Notes/demo.md',
      name: 'demo.md',
      parentDir: 'D:/Notes',
      content: 'hello',
      readOnly: false,
    });

    useDocumentStore.getState().updateContent('hello world');
    expect(useDocumentStore.getState().isDirty).toBe(true);

    // 撤销回原始内容应自动恢复为干净态
    useDocumentStore.getState().updateContent('hello');
    expect(useDocumentStore.getState().isDirty).toBe(false);

    useDocumentStore.getState().updateContent('final text');
    expect(useDocumentStore.getState().isDirty).toBe(true);
    useDocumentStore.getState().markSaved('final text');
    expect(useDocumentStore.getState().isDirty).toBe(false);
  });

  it('persists theme, locale, and deduplicated recent paths', () => {
    const prefs = usePreferencesStore.getState();
    prefs.setTheme('dark');
    prefs.setLocale('en-US');
    prefs.recordRecentWorkspace('D:/Notes/A');
    prefs.recordRecentWorkspace('D:/Notes/B');
    prefs.recordRecentWorkspace('D:/Notes/A');

    const latest = usePreferencesStore.getState();
    expect(latest.resolvedTheme).toBe('dark');
    expect(latest.locale).toBe('en-US');
    expect(latest.recentWorkspaces.map((item) => item.path)).toEqual([
      'D:/Notes/A',
      'D:/Notes/B',
    ]);

    const persisted = JSON.parse(
      window.localStorage.getItem('nibdown.preferences.v1') || '{}',
    ) as { theme: string; locale: string };
    expect(persisted.theme).toBe('dark');
    expect(persisted.locale).toBe('en-US');
  });
});
