import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  selectActiveTab,
  useDocumentStore,
} from '@/stores/documentStore';
import {
  MAX_TAB_SESSIONS,
  STANDALONE_TAB_SESSION_KEY,
  usePreferencesStore,
} from '@/stores/preferencesStore';
import { useWorkspaceStore } from '@/stores/workspaceStore';

describe('documentStore & preferencesStore', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useDocumentStore.getState().clearDocument();
    usePreferencesStore.getState().setTheme('system');
    usePreferencesStore.getState().setLocale('zh-CN');
    usePreferencesStore.getState().setEditorFontSize(16);
    usePreferencesStore.getState().setEditorPageWidth('standard');
    usePreferencesStore.getState().setDefaultEditorMode('wysiwyg');
    usePreferencesStore.getState().setSourceLineWrap(true);
    usePreferencesStore.getState().setSourceShowLineNumbers(false);
    usePreferencesStore.getState().setAutoSave(true);
    usePreferencesStore.getState().setAutoSaveDelayMs(1000);
    usePreferencesStore.getState().setRestoreLastSession(true);
    usePreferencesStore.getState().setAutoCheckUpdate(true);
    usePreferencesStore.getState().setSkippedUpdateVersion(null);
    usePreferencesStore.setState({
      recentWorkspaces: [],
      recentFiles: [],
      tabSessions: {},
    });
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

    const initialTab = selectActiveTab(useDocumentStore.getState());
    expect(initialTab?.isDirty).toBe(false);
    expect(initialTab?.editorMode).toBe('wysiwyg');

    useDocumentStore.getState().toggleEditorMode();
    expect(selectActiveTab(useDocumentStore.getState())?.editorMode).toBe('source');
    expect(selectActiveTab(useDocumentStore.getState())?.isDirty).toBe(false);

    useDocumentStore.getState().toggleEditorMode();
    expect(selectActiveTab(useDocumentStore.getState())?.editorMode).toBe('wysiwyg');
    expect(selectActiveTab(useDocumentStore.getState())?.isDirty).toBe(false);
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
    expect(selectActiveTab(useDocumentStore.getState())?.isDirty).toBe(true);

    // 撤销回原始内容应自动恢复为干净态
    useDocumentStore.getState().updateContent('hello');
    expect(selectActiveTab(useDocumentStore.getState())?.isDirty).toBe(false);

    useDocumentStore.getState().updateContent('final text');
    expect(selectActiveTab(useDocumentStore.getState())?.isDirty).toBe(true);
    useDocumentStore.getState().markSaved('final text');
    expect(selectActiveTab(useDocumentStore.getState())?.isDirty).toBe(false);
  });

  it('deduplicates open tabs, preserves per-tab mode/scroll, reorders, and selects adjacent tab on close', () => {
    const store = useDocumentStore.getState();
    const idA = store.openDocument({
      path: 'D:/Notes/a.md',
      name: 'a.md',
      parentDir: 'D:/Notes',
      content: 'A',
      readOnly: false,
    });
    const idB = store.openDocument({
      path: 'D:/Notes/b.md',
      name: 'b.md',
      parentDir: 'D:/Notes',
      content: 'B',
      readOnly: false,
    });
    const idC = store.openDocument({
      path: 'D:/Notes/c.md',
      name: 'c.md',
      parentDir: 'D:/Notes',
      content: 'C',
      readOnly: false,
    });

    // 重复打开已存在文件应直接激活且不新增标签
    const reopenedA = useDocumentStore.getState().openDocument({
      path: 'D:/Notes/a.md',
      name: 'a.md',
      parentDir: 'D:/Notes',
      content: 'A',
      readOnly: false,
    });
    expect(reopenedA).toBe(idA);
    expect(useDocumentStore.getState().tabs).toHaveLength(3);
    expect(useDocumentStore.getState().activeTabId).toBe(idA);

    // 各标签独立保留编辑模式与滚动位置
    useDocumentStore.getState().setEditorMode('source', idA);
    useDocumentStore.getState().setTabScrollTop(idA, 'source', 240);
    useDocumentStore.getState().setTabScrollTop(idB, 'wysiwyg', 120);
    useDocumentStore.getState().activateTab(idB);
    expect(selectActiveTab(useDocumentStore.getState())?.editorMode).toBe('wysiwyg');
    expect(selectActiveTab(useDocumentStore.getState())?.scrollTopWysiwyg).toBe(120);
    useDocumentStore.getState().activateTab(idA);
    expect(selectActiveTab(useDocumentStore.getState())?.editorMode).toBe('source');
    expect(selectActiveTab(useDocumentStore.getState())?.scrollTopSource).toBe(240);

    // 拖拽重排：[a, b, c] -> [b, c, a]
    useDocumentStore.getState().reorderTabs(idA, idC);
    expect(useDocumentStore.getState().tabs.map((tab) => tab.id)).toEqual([
      idB,
      idC,
      idA,
    ]);

    // 关闭最后一个激活标签回落左侧（idC）
    useDocumentStore.getState().closeTabs([idA]);
    expect(useDocumentStore.getState().activeTabId).toBe(idC);

    // 重新打开后关闭中间激活标签优先回落右侧
    const idD = useDocumentStore.getState().openDocument({
      path: 'D:/Notes/d.md',
      name: 'd.md',
      parentDir: 'D:/Notes',
      content: 'D',
      readOnly: false,
    });
    useDocumentStore.getState().activateTab(idC);
    useDocumentStore.getState().closeTabs([idC]);
    expect(useDocumentStore.getState().activeTabId).toBe(idD);

    // 清空所有剩余标签回到空态
    useDocumentStore.getState().closeTabs([idB, idD]);
    expect(useDocumentStore.getState().tabs).toHaveLength(0);
    expect(useDocumentStore.getState().activeTabId).toBeNull();
  });

  it('isolates activeHeadingByTabId from tabs reference and cleans it on reload, close, and clear', () => {
    const idA = useDocumentStore.getState().openDocument({
      path: 'D:/Notes/a.md',
      name: 'a.md',
      parentDir: 'D:/Notes',
      content: '# A1\n## A2\n### A3',
      readOnly: false,
    });
    const idB = useDocumentStore.getState().openDocument({
      path: 'D:/Notes/b.md',
      name: 'b.md',
      parentDir: 'D:/Notes',
      content: '# B1\n## B2',
      readOnly: false,
    });

    const prevTabs = useDocumentStore.getState().tabs;
    useDocumentStore.getState().setTabActiveHeading(idA, 2);
    useDocumentStore.getState().setTabActiveHeading(idB, 1);

    expect(useDocumentStore.getState().tabs).toBe(prevTabs);
    expect(useDocumentStore.getState().activeHeadingByTabId[idA]).toBe(2);
    expect(useDocumentStore.getState().activeHeadingByTabId[idB]).toBe(1);

    const prevMap = useDocumentStore.getState().activeHeadingByTabId;
    useDocumentStore.getState().setTabActiveHeading(idA, 2);
    expect(useDocumentStore.getState().activeHeadingByTabId).toBe(prevMap);

    // 重新加载已变更的非脏文档时重置该标签高亮索引
    useDocumentStore.getState().openDocument({
      path: 'D:/Notes/a.md',
      name: 'a.md',
      parentDir: 'D:/Notes',
      content: '# A1 updated',
      readOnly: false,
    });
    expect(useDocumentStore.getState().activeHeadingByTabId[idA]).toBeUndefined();
    expect(useDocumentStore.getState().activeHeadingByTabId[idB]).toBe(1);

    useDocumentStore.getState().setTabActiveHeading(idA, 0);
    useDocumentStore.getState().closeTabs([idA]);
    expect(useDocumentStore.getState().activeHeadingByTabId[idA]).toBeUndefined();
    expect(useDocumentStore.getState().activeHeadingByTabId[idB]).toBe(1);

    useDocumentStore.getState().clearDocument();
    expect(useDocumentStore.getState().activeHeadingByTabId).toEqual({});
  });

  it('updates tab paths in place on file or directory rename and supports lazy tab hydration', () => {
    const store = useDocumentStore.getState();
    const activeId = store.restoreLazyTabs(
      ['D:/Notes/sub/one.md', 'D:/Notes/sub/two.md', 'D:/Notes/other.md'],
      'D:/Notes/sub/two.md',
    );
    expect(activeId).not.toBeNull();
    expect(useDocumentStore.getState().tabs.every((t) => !t.loaded)).toBe(true);
    expect(selectActiveTab(useDocumentStore.getState())?.name).toBe('two.md');

    useDocumentStore.getState().hydrateTab(activeId!, {
      path: 'D:/Notes/sub/two.md',
      name: 'two.md',
      parentDir: 'D:/Notes/sub',
      content: '# Two',
      readOnly: false,
    });
    expect(selectActiveTab(useDocumentStore.getState())?.loaded).toBe(true);
    expect(selectActiveTab(useDocumentStore.getState())?.currentMarkdown).toBe('# Two');

    const matchedIds = useDocumentStore
      .getState()
      .getTabIdsMatchingPath('D:/Notes/sub');
    expect(matchedIds).toHaveLength(2);

    useDocumentStore
      .getState()
      .updatePathsOnRename('D:/Notes/sub', 'D:/Notes/renamed');
    expect(
      useDocumentStore.getState().tabs.map((tab) => ({
        path: tab.path,
        name: tab.name,
        parentDir: tab.parentDir,
      })),
    ).toEqual([
      {
        path: 'D:/Notes/renamed/one.md',
        name: 'one.md',
        parentDir: 'D:/Notes/renamed',
      },
      {
        path: 'D:/Notes/renamed/two.md',
        name: 'two.md',
        parentDir: 'D:/Notes/renamed',
      },
      {
        path: 'D:/Notes/other.md',
        name: 'other.md',
        parentDir: 'D:/Notes',
      },
    ]);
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

  it('persists workspace-scoped tabSessions with LRU pruning and standalone key', () => {
    const prefs = usePreferencesStore.getState();
    prefs.saveTabSession(null, ['D:/Solo/1.md', 'D:/Solo/2.md'], 'D:/Solo/2.md');
    expect(prefs.getTabSession(null)?.activePath).toBe('D:/Solo/2.md');
    expect(usePreferencesStore.getState().tabSessions[STANDALONE_TAB_SESSION_KEY]).toBeTruthy();

    vi.useFakeTimers();
    for (let i = 0; i < MAX_TAB_SESSIONS + 3; i += 1) {
      vi.advanceTimersByTime(10);
      prefs.saveTabSession(`D:/WS-${i}`, [`D:/WS-${i}/a.md`], `D:/WS-${i}/a.md`);
    }
    vi.useRealTimers();

    const sessions = usePreferencesStore.getState().tabSessions;
    expect(Object.keys(sessions)).toHaveLength(MAX_TAB_SESSIONS);
    expect(prefs.getTabSession('D:/WS-0')).toBeNull();
    expect(prefs.getTabSession(`D:/WS-${MAX_TAB_SESSIONS + 2}`)).not.toBeNull();

    prefs.clearTabSession(`D:/WS-${MAX_TAB_SESSIONS + 2}`);
    expect(prefs.getTabSession(`D:/WS-${MAX_TAB_SESSIONS + 2}`)).toBeNull();
  });

  it('defaults autoSave and tabSessions safely for legacy persisted preferences', async () => {
    window.localStorage.setItem(
      'nibdown.preferences.v1',
      JSON.stringify({
        theme: 'dark',
        locale: 'en-US',
        recentWorkspaces: [],
        recentFiles: [],
      }),
    );
    vi.resetModules();
    const { usePreferencesStore: reloadedStore } = await import(
      '@/stores/preferencesStore'
    );
    expect(reloadedStore.getState().autoSave).toBe(true);
    expect(reloadedStore.getState().autoSaveDelayMs).toBe(1000);
    expect(reloadedStore.getState().restoreLastSession).toBe(true);
    expect(reloadedStore.getState().editorFontSize).toBe(16);
    expect(reloadedStore.getState().editorPageWidth).toBe('standard');
    expect(reloadedStore.getState().defaultEditorMode).toBe('wysiwyg');
    expect(reloadedStore.getState().sourceLineWrap).toBe(true);
    expect(reloadedStore.getState().sourceShowLineNumbers).toBe(false);
    expect(reloadedStore.getState().autoCheckUpdate).toBe(true);
    expect(reloadedStore.getState().skippedUpdateVersion).toBeNull();
    expect(reloadedStore.getState().tabSessions).toEqual({});
    expect(reloadedStore.getState().theme).toBe('dark');
    expect(reloadedStore.getState().locale).toBe('en-US');
  });

  it('falls back safely on invalid settings values while preserving valid fields', async () => {
    window.localStorage.setItem(
      'nibdown.preferences.v1',
      JSON.stringify({
        theme: 'light',
        locale: 'en-US',
        editorFontSize: 99,
        editorPageWidth: 'ultra-wide',
        defaultEditorMode: 'split',
        sourceLineWrap: 'yes',
        sourceShowLineNumbers: 1,
        autoSaveDelayMs: 1234,
        restoreLastSession: 'nope',
      }),
    );
    vi.resetModules();
    const { usePreferencesStore: reloadedStore } = await import(
      '@/stores/preferencesStore'
    );
    const state = reloadedStore.getState();
    expect(state.theme).toBe('light');
    expect(state.locale).toBe('en-US');
    expect(state.editorFontSize).toBe(16);
    expect(state.editorPageWidth).toBe('standard');
    expect(state.defaultEditorMode).toBe('wysiwyg');
    expect(state.sourceLineWrap).toBe(true);
    expect(state.sourceShowLineNumbers).toBe(false);
    expect(state.autoSaveDelayMs).toBe(1000);
    expect(state.restoreLastSession).toBe(true);
  });

  it('persists editor, session, and auto-save delay preferences and clears recent history', () => {
    const prefs = usePreferencesStore.getState();
    prefs.setEditorFontSize(18);
    prefs.setEditorPageWidth('wide');
    prefs.setDefaultEditorMode('source');
    prefs.setSourceLineWrap(false);
    prefs.setSourceShowLineNumbers(true);
    prefs.setAutoSaveDelayMs(3000);
    prefs.setRestoreLastSession(false);
    prefs.recordRecentWorkspace('D:/Notes/WS');
    prefs.recordRecentFile('D:/Notes/WS/a.md');

    const persisted = JSON.parse(
      window.localStorage.getItem('nibdown.preferences.v1') || '{}',
    ) as {
      editorFontSize: number;
      editorPageWidth: string;
      defaultEditorMode: string;
      sourceLineWrap: boolean;
      sourceShowLineNumbers: boolean;
      autoSaveDelayMs: number;
      restoreLastSession: boolean;
      recentWorkspaces: unknown[];
      recentFiles: unknown[];
    };
    expect(persisted.editorFontSize).toBe(18);
    expect(persisted.editorPageWidth).toBe('wide');
    expect(persisted.defaultEditorMode).toBe('source');
    expect(persisted.sourceLineWrap).toBe(false);
    expect(persisted.sourceShowLineNumbers).toBe(true);
    expect(persisted.autoSaveDelayMs).toBe(3000);
    expect(persisted.restoreLastSession).toBe(false);
    expect(persisted.recentWorkspaces).toHaveLength(1);
    expect(persisted.recentFiles).toHaveLength(1);

    prefs.clearRecentHistory();
    expect(usePreferencesStore.getState().recentWorkspaces).toEqual([]);
    expect(usePreferencesStore.getState().recentFiles).toEqual([]);
    const cleared = JSON.parse(
      window.localStorage.getItem('nibdown.preferences.v1') || '{}',
    ) as { recentWorkspaces: unknown[]; recentFiles: unknown[] };
    expect(cleared.recentWorkspaces).toEqual([]);
    expect(cleared.recentFiles).toEqual([]);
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

  it('handles race-safe markSaved, tab/session guards, and error status reset', () => {
    const store = useDocumentStore.getState();
    const tabAId = store.openDocument({
      path: 'D:/Notes/a.md',
      name: 'a.md',
      parentDir: 'D:/Notes',
      content: 'v0',
      readOnly: false,
    });
    const sessionA = selectActiveTab(useDocumentStore.getState())!.sessionKey;

    useDocumentStore.getState().updateContent('v1', tabAId);
    useDocumentStore.getState().setSaveStatus('saving', null, tabAId);
    // 异步保存 v1 期间用户继续输入 v2
    useDocumentStore.getState().updateContent('v2', tabAId);
    useDocumentStore.getState().markSaved('v1', undefined, {
      tabId: tabAId,
      expectedSessionKey: sessionA,
      expectedPath: 'D:/Notes/a.md',
    });

    const afterStaleSave = useDocumentStore
      .getState()
      .tabs.find((tab) => tab.id === tabAId)!;
    expect(afterStaleSave.currentMarkdown).toBe('v2');
    expect(afterStaleSave.savedMarkdown).toBe('v1');
    expect(afterStaleSave.isDirty).toBe(true);
    expect(afterStaleSave.saveStatus).toBe('idle');

    // 错误态下继续编辑应复位为 idle 并清空错误信息
    useDocumentStore.getState().setSaveStatus('error', 'disk full', tabAId);
    expect(
      useDocumentStore.getState().tabs.find((tab) => tab.id === tabAId)?.saveStatus,
    ).toBe('error');
    useDocumentStore.getState().updateContent('v3', tabAId);
    expect(
      useDocumentStore.getState().tabs.find((tab) => tab.id === tabAId)?.saveStatus,
    ).toBe('idle');
    expect(
      useDocumentStore.getState().tabs.find((tab) => tab.id === tabAId)?.saveError,
    ).toBeNull();

    // 打开 B 后，携带 A 的 tabId/session 的旧回调不会影响 B，也不会错误覆盖 A 的新会话
    const tabBId = useDocumentStore.getState().openDocument({
      path: 'D:/Notes/b.md',
      name: 'b.md',
      parentDir: 'D:/Notes',
      content: 'doc-b',
      readOnly: false,
    });
    useDocumentStore.getState().updateContent('doc-b edited', tabBId);
    useDocumentStore.getState().markSaved('v3', undefined, {
      tabId: tabBId,
      expectedSessionKey: sessionA,
      expectedPath: 'D:/Notes/a.md',
    });

    const docB = useDocumentStore.getState().tabs.find((tab) => tab.id === tabBId)!;
    expect(docB.currentMarkdown).toBe('doc-b edited');
    expect(docB.savedMarkdown).toBe('doc-b');
    expect(docB.isDirty).toBe(true);

    // 匹配路径与会话且内容一致时转为 saved
    useDocumentStore.getState().markSaved('doc-b edited', undefined, {
      tabId: tabBId,
      expectedSessionKey: docB.sessionKey,
      expectedPath: 'D:/Notes/b.md',
    });
    const savedB = useDocumentStore.getState().tabs.find((tab) => tab.id === tabBId)!;
    expect(savedB.isDirty).toBe(false);
    expect(savedB.saveStatus).toBe('saved');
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

  it('applies initialMode only to newly opened, created, or restored tabs', () => {
    const store = useDocumentStore.getState();
    const docId = store.openDocument(
      {
        path: 'D:/Notes/default-src.md',
        name: 'default-src.md',
        parentDir: 'D:/Notes',
        content: '# Source',
        readOnly: false,
      },
      'source',
    );
    expect(selectActiveTab(useDocumentStore.getState())?.editorMode).toBe('source');

    // 手动切到 WYSIWYG 后再次打开同一路径不应被 initialMode 覆盖
    useDocumentStore.getState().setEditorMode('wysiwyg', docId);
    useDocumentStore.getState().openDocument(
      {
        path: 'D:/Notes/default-src.md',
        name: 'default-src.md',
        parentDir: 'D:/Notes',
        content: '# Source',
        readOnly: false,
      },
      'source',
    );
    expect(selectActiveTab(useDocumentStore.getState())?.editorMode).toBe('wysiwyg');

    // 新建未命名文档应采用传入的 initialMode
    useDocumentStore.getState().openUntitled('Untitled.md', 'source');
    expect(selectActiveTab(useDocumentStore.getState())?.editorMode).toBe('source');

    // 懒加载恢复标签应采用传入的 initialMode
    useDocumentStore
      .getState()
      .restoreLazyTabs(['D:/Notes/restored.md'], 'D:/Notes/restored.md', 'source');
    expect(selectActiveTab(useDocumentStore.getState())?.editorMode).toBe('source');
  });
});
