import { act, useEffect, useRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SidebarTree } from '@/components/SidebarTree';
import { TooltipProvider } from '@/components/ui/tooltip';
import {
  DESKTOP_NARROW_MEDIA_QUERY,
  useDesktopNarrowViewport,
} from '@/hooks/useDesktopNarrowViewport';
import type { OutlineHeading } from '@/services/markdown/outline';
import { usePreferencesStore } from '@/stores/preferencesStore';
import { useWorkspaceStore } from '@/stores/workspaceStore';
import type { WorkspaceNode } from '@/types/workspace';

const sampleTree: WorkspaceNode[] = [
  {
    name: 'README.md',
    path: '/notes/README.md',
    isDir: false,
    children: [],
  },
];

const sampleHeadings: OutlineHeading[] = [
  {
    index: 0,
    level: 1,
    text: '环境配置',
    line: 1,
    from: 0,
    to: 6,
  },
];

/** 复现 `EditorWorkspacePage` 中桌面宽窄切换时的侧栏自动收起与偏好恢复逻辑 */
function NarrowCollapseHarness() {
  const isMobile = useWorkspaceStore((state) => state.isMobile);
  const sidebarOpen = useWorkspaceStore((state) => state.sidebarOpen);
  const setSidebarOpen = useWorkspaceStore((state) => state.setSidebarOpen);
  const isNarrowDesktop = useDesktopNarrowViewport(isMobile);
  const prevNarrowDesktopRef = useRef<boolean | null>(null);
  const wideSidebarOpenRef = useRef(true);

  useEffect(() => {
    if (isMobile) {
      prevNarrowDesktopRef.current = null;
      return;
    }
    const prev = prevNarrowDesktopRef.current;
    prevNarrowDesktopRef.current = isNarrowDesktop;

    if (prev === null) {
      if (isNarrowDesktop) {
        wideSidebarOpenRef.current = true;
        setSidebarOpen(false);
      }
      return;
    }

    if (!prev && isNarrowDesktop) {
      wideSidebarOpenRef.current = useWorkspaceStore.getState().sidebarOpen;
      setSidebarOpen(false);
    } else if (prev && !isNarrowDesktop) {
      setSidebarOpen(wideSidebarOpenRef.current);
    }
  }, [isMobile, isNarrowDesktop, setSidebarOpen]);

  return (
    <div
      data-testid="sidebar-state"
      data-narrow={String(isNarrowDesktop)}
      data-open={String(sidebarOpen)}
    />
  );
}

describe('desktop narrow sidebar overlay', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (
      globalThis as typeof globalThis & {
        IS_REACT_ACT_ENVIRONMENT?: boolean;
      }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    usePreferencesStore.setState({ locale: 'zh-CN' });
    useWorkspaceStore.setState({ isMobile: false, sidebarOpen: true });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    vi.useRealTimers();
    container.remove();
    document.body.innerHTML = '';
  });

  it('renders inside a left Sheet overlay in narrow mode and closes on file selection', () => {
    const onSelectFile = vi.fn();
    const onCloseOverlay = vi.fn();
    const noop = vi.fn();

    act(() => {
      root.render(
        <TooltipProvider>
          <SidebarTree
            collapsed={false}
            overlay
            onCloseOverlay={onCloseOverlay}
            activeTab="files"
            hasActiveDoc
            docSessionKey="doc-1"
            headings={sampleHeadings}
            activeTabId="tab-1"
            workspaceRoot="/notes"
            fileTree={sampleTree}
            activeDocPath="/notes/README.md"
            recentWorkspaces={[]}
            recentFiles={[]}
            onSelectTab={noop}
            onSelectHeading={noop}
            onSelectFile={onSelectFile}
            onSelectRecentWorkspace={noop}
            onOpenFolder={noop}
            onCreateFile={noop}
            onCreateFolder={noop}
            onRenameEntry={noop}
            onDeleteEntry={noop}
          />
        </TooltipProvider>,
      );
    });

    expect(container.querySelector('aside')).toBeNull();
    const sheet = document.body.querySelector('[data-slot="sheet-content"]');
    expect(sheet).not.toBeNull();
    expect(sheet?.getAttribute('data-side')).toBe('left');

    const fileBtn = Array.from(sheet?.querySelectorAll('button') ?? []).find(
      (btn) => btn.textContent?.includes('README.md'),
    );
    expect(fileBtn).toBeDefined();

    act(() => {
      fileBtn?.click();
    });
    expect(onCloseOverlay).toHaveBeenCalledTimes(1);
    expect(onSelectFile).toHaveBeenCalledWith('/notes/README.md');
  });

  it('closes overlay when selecting an outline heading', () => {
    const onSelectHeading = vi.fn();
    const onCloseOverlay = vi.fn();
    const noop = vi.fn();

    act(() => {
      root.render(
        <TooltipProvider>
          <SidebarTree
            collapsed={false}
            overlay
            onCloseOverlay={onCloseOverlay}
            activeTab="outline"
            hasActiveDoc
            docSessionKey="doc-1"
            headings={sampleHeadings}
            activeTabId="tab-1"
            workspaceRoot="/notes"
            fileTree={sampleTree}
            activeDocPath="/notes/README.md"
            recentWorkspaces={[]}
            recentFiles={[]}
            onSelectTab={noop}
            onSelectHeading={onSelectHeading}
            onSelectFile={noop}
            onSelectRecentWorkspace={noop}
            onOpenFolder={noop}
            onCreateFile={noop}
            onCreateFolder={noop}
            onRenameEntry={noop}
            onDeleteEntry={noop}
          />
        </TooltipProvider>,
      );
    });

    const headingBtn = Array.from(document.body.querySelectorAll('button')).find(
      (btn) => btn.textContent?.includes('环境配置'),
    );
    expect(headingBtn).toBeDefined();

    act(() => {
      headingBtn?.click();
    });
    expect(onCloseOverlay).toHaveBeenCalledTimes(1);
    expect(onSelectHeading).toHaveBeenCalledWith(sampleHeadings[0]);
  });

  it('closes overlay immediately and defers create-file dialog action to next macrotask', () => {
    vi.useFakeTimers();
    const onCreateFile = vi.fn();
    const onCloseOverlay = vi.fn();
    const noop = vi.fn();

    act(() => {
      root.render(
        <TooltipProvider>
          <SidebarTree
            collapsed={false}
            overlay
            onCloseOverlay={onCloseOverlay}
            activeTab="files"
            hasActiveDoc
            docSessionKey="doc-1"
            headings={sampleHeadings}
            activeTabId="tab-1"
            workspaceRoot="/notes"
            fileTree={sampleTree}
            activeDocPath="/notes/README.md"
            recentWorkspaces={[]}
            recentFiles={[]}
            onSelectTab={noop}
            onSelectHeading={noop}
            onSelectFile={noop}
            onSelectRecentWorkspace={noop}
            onOpenFolder={noop}
            onCreateFile={onCreateFile}
            onCreateFolder={noop}
            onRenameEntry={noop}
            onDeleteEntry={noop}
          />
        </TooltipProvider>,
      );
    });

    const newNoteBtn = document.body.querySelector<HTMLButtonElement>(
      'button[aria-label="新建笔记"]',
    );
    expect(newNoteBtn).not.toBeNull();

    act(() => {
      newNoteBtn?.click();
    });
    expect(onCloseOverlay).toHaveBeenCalledTimes(1);
    expect(onCreateFile).not.toHaveBeenCalled();

    act(() => {
      vi.runAllTimers();
    });
    expect(onCreateFile).toHaveBeenCalledWith('/notes');
  });

  it('dismisses overlay on Escape key', () => {
    const onCloseOverlay = vi.fn();
    const noop = vi.fn();

    act(() => {
      root.render(
        <TooltipProvider>
          <SidebarTree
            collapsed={false}
            overlay
            onCloseOverlay={onCloseOverlay}
            activeTab="files"
            hasActiveDoc
            docSessionKey="doc-1"
            headings={sampleHeadings}
            activeTabId="tab-1"
            workspaceRoot="/notes"
            fileTree={sampleTree}
            activeDocPath="/notes/README.md"
            recentWorkspaces={[]}
            recentFiles={[]}
            onSelectTab={noop}
            onSelectHeading={noop}
            onSelectFile={noop}
            onSelectRecentWorkspace={noop}
            onOpenFolder={noop}
            onCreateFile={noop}
            onCreateFolder={noop}
            onRenameEntry={noop}
            onDeleteEntry={noop}
          />
        </TooltipProvider>,
      );
    });

    const sheet = document.body.querySelector('[data-slot="sheet-content"]');
    expect(sheet).not.toBeNull();

    act(() => {
      sheet?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
    });
    expect(onCloseOverlay).toHaveBeenCalledTimes(1);
  });

  it('auto-collapses on wide->narrow and restores prior sidebar preference on narrow->wide', () => {
    const originalMatchMedia = window.matchMedia;
    let currentMatches = false;
    const listeners = new Set<(event: MediaQueryListEvent) => void>();

    window.matchMedia = vi.fn((query: string) => ({
      matches: currentMatches,
      media: query,
      onchange: null,
      addEventListener: (
        _type: string,
        listener: (event: MediaQueryListEvent) => void,
      ) => listeners.add(listener),
      removeEventListener: (
        _type: string,
        listener: (event: MediaQueryListEvent) => void,
      ) => listeners.delete(listener),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })) as unknown as typeof window.matchMedia;

    const emitResize = (narrow: boolean) => {
      currentMatches = narrow;
      const event = {
        matches: narrow,
        media: DESKTOP_NARROW_MEDIA_QUERY,
      } as MediaQueryListEvent;
      for (const listener of listeners) {
        listener(event);
      }
    };

    try {
      act(() => {
        root.render(<NarrowCollapseHarness />);
      });
      expect(useWorkspaceStore.getState().sidebarOpen).toBe(true);

      act(() => {
        emitResize(true);
      });
      expect(useWorkspaceStore.getState().sidebarOpen).toBe(false);

      act(() => {
        emitResize(false);
      });
      expect(useWorkspaceStore.getState().sidebarOpen).toBe(true);

      // 宽屏手动收起后再切窄再切宽，应保持此前收起偏好
      act(() => {
        useWorkspaceStore.getState().setSidebarOpen(false);
      });
      act(() => {
        emitResize(true);
      });
      expect(useWorkspaceStore.getState().sidebarOpen).toBe(false);
      act(() => {
        emitResize(false);
      });
      expect(useWorkspaceStore.getState().sidebarOpen).toBe(false);
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });
});
