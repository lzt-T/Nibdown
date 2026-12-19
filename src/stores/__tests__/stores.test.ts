import { beforeEach, describe, expect, it } from 'vitest';
import { useDocumentStore } from '@/stores/documentStore';
import { usePreferencesStore } from '@/stores/preferencesStore';
import { useWorkspaceStore } from '@/stores/workspaceStore';

describe('documentStore & preferencesStore', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useDocumentStore.getState().clearDocument();
    usePreferencesStore.getState().setTheme('system');
    usePreferencesStore.getState().setLocale('zh-CN');
    usePreferencesStore.getState().setAutoSave(true);
    usePreferencesStore.getState().setAutoCheckUpdate(true);
    usePreferencesStore.getState().setSkippedUpdateVersion(null);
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
    ) as { theme: string; locale: string; autoSave: boolean };
    expect(persisted.theme).toBe('dark');
    expect(persisted.locale).toBe('en-US');
    expect(persisted.autoSave).toBe(true);

    prefs.setAutoSave(false);
    expect(usePreferencesStore.getState().autoSave).toBe(false);
    const updated = JSON.parse(
      window.localStorage.getItem('nibdown.preferences.v1') || '{}',
    ) as { autoSave: boolean };
    expect(updated.autoSave).toBe(false);
  });

  it('defaults autoSave to true for legacy persisted preferences missing autoSave', async () => {
    window.localStorage.setItem(
      'nibdown.preferences.v1',
      JSON.stringify({
        theme: 'dark',
        locale: 'en-US',
        recentWorkspaces: [],
        recentFiles: [],
      }),
    );
    const { vi } = await import('vitest');
    vi.resetModules();
    const { usePreferencesStore: reloadedStore } = await import(
      '@/stores/preferencesStore'
    );
    expect(reloadedStore.getState().autoSave).toBe(true);
    expect(reloadedStore.getState().autoCheckUpdate).toBe(true);
    expect(reloadedStore.getState().skippedUpdateVersion).toBeNull();
    expect(reloadedStore.getState().theme).toBe('dark');
    expect(reloadedStore.getState().locale).toBe('en-US');
  });

  it('persists autoCheckUpdate and skippedUpdateVersion preferences', () => {
    const prefs = usePreferencesStore.getState();
    prefs.setAutoCheckUpdate(false);
    prefs.setSkippedUpdateVersion(' 0.2.0 ');

    const persisted = JSON.parse(
      window.localStorage.getItem('nibdown.preferences.v1') || '{}',
    ) as { autoCheckUpdate: boolean; skippedUpdateVersion: string | null };
    expect(persisted.autoCheckUpdate).toBe(false);
    expect(persisted.skippedUpdateVersion).toBe('0.2.0');

    prefs.setSkippedUpdateVersion('   ');
    expect(usePreferencesStore.getState().skippedUpdateVersion).toBeNull();
  });

  it('handles race-safe markSaved, session guards, and error status reset', () => {
    const store = useDocumentStore.getState();
    store.openDocument({
      path: 'D:/Notes/a.md',
      name: 'a.md',
      parentDir: 'D:/Notes',
      content: 'v0',
      readOnly: false,
    });
    const sessionA = useDocumentStore.getState().docSessionKey;

    useDocumentStore.getState().updateContent('v1');
    useDocumentStore.getState().setSaveStatus('saving');
    // 异步保存 v1 期间用户继续输入 v2
    useDocumentStore.getState().updateContent('v2');
    useDocumentStore.getState().markSaved('v1', undefined, {
      expectedSessionKey: sessionA,
      expectedPath: 'D:/Notes/a.md',
    });

    const afterStaleSave = useDocumentStore.getState();
    expect(afterStaleSave.currentMarkdown).toBe('v2');
    expect(afterStaleSave.savedMarkdown).toBe('v1');
    expect(afterStaleSave.isDirty).toBe(true);
    expect(afterStaleSave.saveStatus).toBe('idle');

    // 错误态下继续编辑应复位为 idle 并清空错误信息
    useDocumentStore.getState().setSaveStatus('error', 'disk full');
    expect(useDocumentStore.getState().saveStatus).toBe('error');
    useDocumentStore.getState().updateContent('v3');
    expect(useDocumentStore.getState().saveStatus).toBe('idle');
    expect(useDocumentStore.getState().saveError).toBeNull();

    // 切换文档后旧会话的 markSaved 回调必须被忽略
    useDocumentStore.getState().openDocument({
      path: 'D:/Notes/b.md',
      name: 'b.md',
      parentDir: 'D:/Notes',
      content: 'doc-b',
      readOnly: false,
    });
    useDocumentStore.getState().updateContent('doc-b edited');
    useDocumentStore.getState().markSaved('v3', undefined, {
      expectedSessionKey: sessionA,
      expectedPath: 'D:/Notes/a.md',
    });

    const docB = useDocumentStore.getState();
    expect(docB.currentMarkdown).toBe('doc-b edited');
    expect(docB.savedMarkdown).toBe('doc-b');
    expect(docB.isDirty).toBe(true);
    expect(docB.saveStatus).toBe('idle');

    // 匹配路径与会话且内容一致时转为 saved
    useDocumentStore.getState().markSaved('doc-b edited', undefined, {
      expectedSessionKey: docB.docSessionKey,
      expectedPath: 'D:/Notes/b.md',
    });
    expect(useDocumentStore.getState().isDirty).toBe(false);
    expect(useDocumentStore.getState().saveStatus).toBe('saved');
  });

  it('toggles sidebarTab and outline panel state cleanly', () => {
    const ws = useWorkspaceStore.getState();
    ws.setSidebarOpen(true);
    ws.setSidebarTab('files');

    expect(useWorkspaceStore.getState().sidebarTab).toBe('files');

    // 侧栏收起时触发 toggleOutlinePanel 应展开并切到大纲
    ws.setSidebarOpen(false);
    ws.toggleOutlinePanel();
    expect(useWorkspaceStore.getState().sidebarOpen).toBe(true);
    expect(useWorkspaceStore.getState().sidebarTab).toBe('outline');

    // 已展开且位于大纲页时再次触发应切回文件
    ws.toggleOutlinePanel();
    expect(useWorkspaceStore.getState().sidebarOpen).toBe(true);
    expect(useWorkspaceStore.getState().sidebarTab).toBe('files');

    // 已展开且位于文件页时触发应切到大纲
    ws.toggleOutlinePanel();
    expect(useWorkspaceStore.getState().sidebarOpen).toBe(true);
    expect(useWorkspaceStore.getState().sidebarTab).toBe('outline');
  });
});
