import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  resolveDesktopTopBarDensity,
  TopBar,
} from '@/components/TopBar';
import { TooltipProvider } from '@/components/ui/tooltip';
import { usePreferencesStore } from '@/stores/preferencesStore';

type ResizeObserverMockInstance = {
  callback: ResizeObserverCallback;
  target: Element | null;
};

describe('desktop TopBar width-adaptive density tiers', () => {
  let container: HTMLDivElement;
  let root: Root;
  let currentWidth: number;
  let originalResizeObserver: typeof globalThis.ResizeObserver | undefined;
  let originalGetBoundingClientRect: typeof HTMLElement.prototype.getBoundingClientRect;
  let observerInstances: ResizeObserverMockInstance[];

  const renderTopBar = (locale: 'zh-CN' | 'en-US' = 'zh-CN') => {
    const callbacks = {
      onToggleNavigation: vi.fn(),
      onOpenFolder: vi.fn(),
      onOpenFile: vi.fn(),
      onCreateNote: vi.fn(),
      onImportNote: vi.fn(),
      onExportNote: vi.fn(),
      onToggleMode: vi.fn(),
      onSave: vi.fn(),
      onToggleAutoSave: vi.fn(),
      onSelectTheme: vi.fn(),
      onOpenSettings: vi.fn(),
    };

    act(() => {
      usePreferencesStore.setState({ locale });
      root.render(
        <TooltipProvider>
          <TopBar
            isMobile={false}
            docName="notes.md"
            hasDocPath
            docParentLabel="workspace / docs"
            hideDocTitle
            isDirty={false}
            readOnly={false}
            autoSave
            saveStatus="idle"
            saveError={null}
            editorMode="wysiwyg"
            theme="light"
            hasUnreadUpdate
            {...callbacks}
          />
        </TooltipProvider>,
      );
    });

    return callbacks;
  };

  const triggerHeaderResize = (width: number) => {
    currentWidth = width;
    act(() => {
      for (const instance of observerInstances) {
        if (!instance.target) continue;
        instance.callback(
          [
            {
              target: instance.target,
              contentRect: {
                width,
                height: 44,
                top: 0,
                left: 0,
                right: width,
                bottom: 44,
                x: 0,
                y: 0,
                toJSON: () => ({}),
              },
            } as ResizeObserverEntry,
          ],
          {} as ResizeObserver,
        );
      }
    });
  };

  beforeEach(() => {
    (
      globalThis as typeof globalThis & {
        IS_REACT_ACT_ENVIRONMENT?: boolean;
      }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    currentWidth = 700;
    observerInstances = [];
    originalResizeObserver = globalThis.ResizeObserver;
    originalGetBoundingClientRect = HTMLElement.prototype.getBoundingClientRect;

    HTMLElement.prototype.getBoundingClientRect = function () {
      return {
        width: currentWidth,
        height: 44,
        top: 0,
        left: 0,
        right: currentWidth,
        bottom: 44,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      };
    };

    globalThis.ResizeObserver = class MockResizeObserver {
      private record: ResizeObserverMockInstance;

      constructor(callback: ResizeObserverCallback) {
        this.record = { callback, target: null };
        observerInstances.push(this.record);
      }

      observe(target: Element) {
        this.record.target = target;
      }

      unobserve() {
        this.record.target = null;
      }

      disconnect() {
        this.record.target = null;
      }
    };

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    if (originalResizeObserver) {
      globalThis.ResizeObserver = originalResizeObserver;
    } else {
      delete (globalThis as { ResizeObserver?: typeof ResizeObserver })
        .ResizeObserver;
    }
    HTMLElement.prototype.getBoundingClientRect = originalGetBoundingClientRect;
    container.remove();
    document.body.innerHTML = '';
  });

  it('maps width thresholds cleanly', () => {
    expect(resolveDesktopTopBarDensity(620)).toBe('wide');
    expect(resolveDesktopTopBarDensity(619)).toBe('medium');
    expect(resolveDesktopTopBarDensity(440)).toBe('medium');
    expect(resolveDesktopTopBarDensity(439)).toBe('compact');
    expect(resolveDesktopTopBarDensity(360)).toBe('compact');
  });

  it('renders full controls and parent label in wide tier', () => {
    currentWidth = 700;
    renderTopBar('zh-CN');

    const header = container.querySelector('header');
    expect(header?.getAttribute('data-density')).toBe('wide');
    expect(header?.textContent).toContain('workspace / docs');
    expect(header?.querySelector('button[aria-label="打开文件夹"]')).not.toBeNull();
    expect(header?.querySelector('button[aria-label="外观主题"]')).not.toBeNull();
    expect(header?.querySelector('button[aria-label="更多操作"]')).toBeNull();
    expect(header?.textContent).toContain('已保存');
  });

  it('switches to flex layout and hides parent label in medium tier', () => {
    currentWidth = 520;
    renderTopBar('zh-CN');

    const header = container.querySelector('header');
    expect(header?.getAttribute('data-density')).toBe('medium');
    expect(header?.textContent).not.toContain('workspace / docs');
    expect(header?.querySelector('button[aria-label="打开文件夹"]')).not.toBeNull();
    expect(header?.querySelector('button[aria-label="外观主题"]')).not.toBeNull();
    expect(header?.textContent).toContain('已保存');
  });

  it('folds secondary actions into overflow menu and compacts SaveControl below 440px (zh-CN)', () => {
    currentWidth = 700;
    renderTopBar('zh-CN');

    triggerHeaderResize(380);
    const header = container.querySelector('header');
    expect(header?.getAttribute('data-density')).toBe('compact');
    expect(header?.textContent).not.toContain('workspace / docs');
    expect(header?.querySelector('button[aria-label="打开文件夹"]')).toBeNull();
    expect(header?.querySelector('button[aria-label="打开文件"]')).toBeNull();
    expect(header?.querySelector('button[aria-label="新建笔记"]')).toBeNull();
    expect(header?.querySelector('button[aria-label="外观主题"]')).toBeNull();
    expect(header?.querySelector('button[aria-label="更多操作"]')).not.toBeNull();
    expect(header?.querySelector('button[aria-label="已保存"]')).not.toBeNull();
    expect(header?.textContent).not.toContain('已保存');
    expect(header?.querySelector('button[aria-label="切换侧边栏"]')).not.toBeNull();
    expect(header?.querySelector('button[aria-label="设置"]')).not.toBeNull();
    expect(header?.querySelector('[role="tablist"]')).not.toBeNull();

    const moreBtn = header?.querySelector<HTMLButtonElement>(
      'button[aria-label="更多操作"]',
    );
    act(() => {
      moreBtn?.focus();
      moreBtn?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
      );
    });
    const bodyText = document.body.textContent ?? '';
    expect(bodyText).toContain('打开文件夹');
    expect(bodyText).toContain('打开文件');
    expect(bodyText).toContain('新建笔记');
    expect(bodyText).toContain('外观主题');
  });

  it('keeps key controls accessible in compact tier under en-US locale', () => {
    currentWidth = 380;
    renderTopBar('en-US');

    const header = container.querySelector('header');
    expect(header?.getAttribute('data-density')).toBe('compact');
    expect(header?.querySelector('button[aria-label="Toggle Sidebar"]')).not.toBeNull();
    expect(header?.querySelector('button[aria-label="More Actions"]')).not.toBeNull();
    expect(header?.querySelector('button[aria-label="Saved"]')).not.toBeNull();
    expect(header?.querySelector('button[aria-label="Settings"]')).not.toBeNull();
    expect(header?.textContent).not.toContain('Saved');
  });
});
