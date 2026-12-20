import { act, memo } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MobileDrawer } from '@/components/MobileDrawer';
import { MobileTabSwitcher } from '@/components/MobileTabSwitcher';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import type { OutlineHeading } from '@/services/markdown/outline';
import { useDocumentStore } from '@/stores/documentStore';
import { useWorkspaceStore } from '@/stores/workspaceStore';

describe('mobile drawer animation & re-render isolation', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (
      globalThis as typeof globalThis & {
        IS_REACT_ACT_ENVIRONMENT?: boolean;
      }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    useWorkspaceStore.setState({
      isMobile: true,
      mobileDrawerOpen: false,
      mobileTabSwitcherOpen: false,
    });
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    useDocumentStore.getState().clearDocument();
    container.remove();
    document.body.innerHTML = '';
  });

  it('uses nb-sheet-* GPU classes without tw-animate-css or transition conflicts', () => {
    act(() => {
      root.render(
        <Sheet open onOpenChange={() => undefined}>
          <SheetContent side="left" aria-describedby={undefined}>
            <SheetTitle>测试抽屉</SheetTitle>
          </SheetContent>
        </Sheet>,
      );
    });

    const overlay = document.body.querySelector('[data-slot="sheet-overlay"]');
    const content = document.body.querySelector('[data-slot="sheet-content"]');
    expect(overlay).not.toBeNull();
    expect(content).not.toBeNull();
    expect(overlay?.classList.contains('nb-sheet-overlay')).toBe(true);
    expect(content?.classList.contains('nb-sheet-content')).toBe(true);
    expect(content?.getAttribute('data-side')).toBe('left');

    for (const el of [overlay, content]) {
      const cls = el?.getAttribute('class') ?? '';
      expect(cls).not.toContain('animate-in');
      expect(cls).not.toContain('animate-out');
      expect(cls).not.toContain('fade-in-0');
      expect(cls).not.toContain('fade-out-0');
      expect(cls.split(/\s+/)).not.toContain('transition');
    }
  });

  it('isolates shell and memoized editor renders when toggling mobileDrawerOpen and mobileTabSwitcherOpen', () => {
    let shellRenders = 0;
    let topBarRenders = 0;
    let editorRenders = 0;

    const StubTopBar = memo(function StubTopBar() {
      topBarRenders += 1;
      return <header>topbar</header>;
    });
    const StubEditor = memo(function StubEditor() {
      editorRenders += 1;
      return <main>editor</main>;
    });

    const noop = vi.fn();

    function TestShell() {
      shellRenders += 1;
      return (
        <div>
          <StubTopBar />
          <StubEditor />
          <MobileDrawer
            activeTab="files"
            docSessionKey="doc-1"
            headings={[]}
            activeTabId={null}
            workspaceRoot="/notes"
            fileTree={[]}
            activeDocPath={null}
            hasActiveDoc={false}
            onSelectTab={noop}
            onSelectHeading={noop}
            onSelectFile={noop}
            onCreateNote={noop}
            onRenameEntry={noop}
            onDeleteEntry={noop}
            onImportNote={noop}
            onExportNote={noop}
            onOpenSettings={noop}
          />
          <MobileTabSwitcher
            tabs={[]}
            activeTabId={null}
            getParentLabel={() => null}
            onSelectTab={noop}
            onCloseTab={noop}
            onCreateNote={noop}
          />
        </div>
      );
    }

    act(() => {
      root.render(<TestShell />);
    });

    expect(shellRenders).toBe(1);
    expect(topBarRenders).toBe(1);
    expect(editorRenders).toBe(1);
    expect(document.body.querySelector('[data-slot="sheet-content"]')).toBeNull();

    act(() => {
      useWorkspaceStore.getState().setMobileDrawerOpen(true);
    });
    expect(document.body.querySelector('[data-side="left"]')).not.toBeNull();
    expect(shellRenders).toBe(1);
    expect(topBarRenders).toBe(1);
    expect(editorRenders).toBe(1);

    act(() => {
      useWorkspaceStore.getState().setMobileDrawerOpen(false);
    });
    expect(document.body.querySelector('[data-side="left"]')).toBeNull();
    expect(shellRenders).toBe(1);
    expect(topBarRenders).toBe(1);
    expect(editorRenders).toBe(1);

    act(() => {
      useWorkspaceStore.getState().setMobileTabSwitcherOpen(true);
    });
    expect(document.body.querySelector('[data-side="bottom"]')).not.toBeNull();
    expect(shellRenders).toBe(1);
    expect(topBarRenders).toBe(1);
    expect(editorRenders).toBe(1);

    act(() => {
      useWorkspaceStore.getState().setMobileTabSwitcherOpen(false);
    });
    expect(shellRenders).toBe(1);
    expect(topBarRenders).toBe(1);
    expect(editorRenders).toBe(1);
  });

  it('isolates shell, top bar, and editor renders when active outline heading changes during scroll', () => {
    const tabId = useDocumentStore.getState().openDocument({
      path: '/notes/long.md',
      name: 'long.md',
      parentDir: '/notes',
      content: '# First\n\n## Second',
      readOnly: false,
    });
    useWorkspaceStore.setState({
      isMobile: true,
      mobileDrawerOpen: true,
      sidebarTab: 'outline',
    });

    const headings: OutlineHeading[] = [
      { id: 'h-0', index: 0, line: 1, level: 1, text: 'First' },
      { id: 'h-1', index: 1, line: 3, level: 2, text: 'Second' },
    ];

    let shellRenders = 0;
    let topBarRenders = 0;
    let editorRenders = 0;

    const StubTopBar = memo(function StubTopBar() {
      topBarRenders += 1;
      return <header>topbar</header>;
    });
    const StubEditor = memo(function StubEditor() {
      editorRenders += 1;
      return <main>editor</main>;
    });
    const noop = vi.fn();

    function TestShell() {
      shellRenders += 1;
      return (
        <div>
          <StubTopBar />
          <StubEditor />
          <MobileDrawer
            activeTab="outline"
            docSessionKey="doc-1"
            headings={headings}
            activeTabId={tabId}
            workspaceRoot="/notes"
            fileTree={[]}
            activeDocPath="/notes/long.md"
            hasActiveDoc
            onSelectTab={noop}
            onSelectHeading={noop}
            onSelectFile={noop}
            onCreateNote={noop}
            onRenameEntry={noop}
            onDeleteEntry={noop}
            onImportNote={noop}
            onExportNote={noop}
            onOpenSettings={noop}
          />
        </div>
      );
    }

    act(() => {
      root.render(<TestShell />);
    });

    expect(shellRenders).toBe(1);
    expect(topBarRenders).toBe(1);
    expect(editorRenders).toBe(1);
    const getButtons = () =>
      Array.from(
        document.body.querySelectorAll<HTMLButtonElement>('nav button[title]'),
      );
    expect(getButtons()[0]?.getAttribute('aria-current')).toBe('location');
    expect(getButtons()[1]?.getAttribute('aria-current')).toBeNull();

    act(() => {
      useDocumentStore.getState().setTabActiveHeading(tabId, 1);
    });

    expect(getButtons()[0]?.getAttribute('aria-current')).toBeNull();
    expect(getButtons()[1]?.getAttribute('aria-current')).toBe('location');
    expect(shellRenders).toBe(1);
    expect(topBarRenders).toBe(1);
    expect(editorRenders).toBe(1);
  });
});
