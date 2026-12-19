import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, memo } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MobileDrawer } from '@/components/MobileDrawer';
import { MobileTabSwitcher } from '@/components/MobileTabSwitcher';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { useWorkspaceStore } from '@/stores/workspaceStore';

const repoRoot = resolve(import.meta.dirname, '../../..');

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
            activeHeadingIndex={null}
            workspaceRoot="/notes"
            fileTree={[]}
            activeDocPath={null}
            hasActiveDoc={false}
            theme="light"
            locale="zh-CN"
            onSelectTab={noop}
            onSelectHeading={noop}
            onSelectFile={noop}
            onCreateNote={noop}
            onRenameEntry={noop}
            onDeleteEntry={noop}
            onImportNote={noop}
            onExportNote={noop}
            onSelectTheme={noop}
            onSelectLocale={noop}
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

  it('defines filter-free nb-sheet-* keyframes and keeps editor-overrides unlayered', () => {
    const themeCss = readFileSync(
      resolve(repoRoot, 'src/styles/theme.css'),
      'utf8',
    );
    const overridesCss = readFileSync(
      resolve(repoRoot, 'src/styles/editor-overrides.css'),
      'utf8',
    );

    const sheetKeyframes = themeCss.match(
      /@keyframes\s+nb-sheet-[^{]+\{(?:[^{}]|\{[^}]*\})*\}/g,
    );
    expect(sheetKeyframes?.length).toBe(10);
    for (const block of sheetKeyframes ?? []) {
      expect(block).not.toContain('filter:');
      expect(block).not.toMatch(/\b(enter|exit)\b/);
    }

    expect(themeCss).not.toContain('.nb-editor-canvas .zt-md');
    expect(overridesCss).not.toContain('@layer');
    expect(overridesCss).toContain('.nb-editor-canvas .zt-md');
  });
});
