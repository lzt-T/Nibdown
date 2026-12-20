import { act, createRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MarkdownEditorPane } from '@/components/MarkdownEditorPane';
import { SourceEditor } from '@/components/SourceEditor';
import type {
  EditorNavigationHandle,
  OutlineHeading,
} from '@/services/markdown/outline';
import { useWorkspaceStore } from '@/stores/workspaceStore';

vi.mock('zt-react-milkdown', () => ({
  MilkdownEditor: () => (
    <div className="zt-md-editor">
      <div className="ProseMirror">
        <h1>Heading 1</h1>
        <h2>Heading 2</h2>
        <h3>Heading 3</h3>
      </div>
    </div>
  ),
}));
vi.mock('zt-react-milkdown/style.css', () => ({}));

/** 构建可手动推进帧的 requestAnimationFrame / cancelAnimationFrame 队列 */
function installRafQueue() {
  let nextId = 1;
  const callbacks = new Map<number, FrameRequestCallback>();
  const origRaf = window.requestAnimationFrame;
  const origCaf = window.cancelAnimationFrame;

  window.requestAnimationFrame = (cb: FrameRequestCallback) => {
    const id = nextId;
    nextId += 1;
    callbacks.set(id, cb);
    return id;
  };
  window.cancelAnimationFrame = (id: number) => {
    callbacks.delete(id);
  };

  return {
    flushNextFrame() {
      const pending = Array.from(callbacks.entries());
      callbacks.clear();
      const now = performance.now();
      for (const [, cb] of pending) {
        cb(now);
      }
    },
    restore() {
      callbacks.clear();
      window.requestAnimationFrame = origRaf;
      window.cancelAnimationFrame = origCaf;
    },
  };
}

/** 构造仅返回指定 top 的简化 DOMRect */
function makeRect(top: number, height = 40): DOMRect {
  return {
    x: 0,
    y: top,
    top,
    left: 0,
    right: 320,
    bottom: top + height,
    width: 320,
    height,
    toJSON: () => ({}),
  };
}

describe('on-demand outline Scroll-Spy & drawer-close jump safety', () => {
  let container: HTMLDivElement;
  let root: Root;
  let rafQueue: ReturnType<typeof installRafQueue>;

  beforeEach(() => {
    (
      globalThis as typeof globalThis & {
        IS_REACT_ACT_ENVIRONMENT?: boolean;
      }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    rafQueue = installRafQueue();
    useWorkspaceStore.setState({
      isMobile: true,
      sidebarOpen: false,
      mobileDrawerOpen: false,
      sidebarTab: 'outline',
    });
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    rafQueue.restore();
    vi.restoreAllMocks();
    container.remove();
    document.body.innerHTML = '';
  });

  it('skips WYSIWYG scroll-spy DOM queries while outline is hidden and syncs immediately when shown', () => {
    const onActiveHeadingChange = vi.fn();

    act(() => {
      root.render(
        <MarkdownEditorPane
          editorKey="doc-spy-1"
          docPath="/notes/doc.md"
          docDir="/notes"
          portableMarkdown={'# Heading 1\n\n## Heading 2\n\n### Heading 3'}
          readOnly={false}
          theme="light"
          locale="zh-CN"
          isMobile
          headingsCount={3}
          onChangePortable={vi.fn()}
          onErrorNotice={vi.fn()}
          onActiveHeadingChange={onActiveHeadingChange}
        />,
      );
    });

    const scrollContainer = container.firstElementChild as HTMLDivElement;
    expect(scrollContainer).not.toBeNull();
    const headingEls = Array.from(
      scrollContainer.querySelectorAll<HTMLElement>('h1, h2, h3'),
    );
    expect(headingEls).toHaveLength(3);

    const tops = [-200, 10, 400];
    vi.spyOn(scrollContainer, 'getBoundingClientRect').mockReturnValue(
      makeRect(0, 500),
    );
    headingEls.forEach((el, idx) => {
      vi.spyOn(el, 'getBoundingClientRect').mockImplementation(() =>
        makeRect(tops[idx]),
      );
    });

    const querySpy = vi.spyOn(scrollContainer, 'querySelectorAll');

    // 大纲抽屉关闭期间滚动不应触发标题查询或高亮回调
    act(() => {
      scrollContainer.dispatchEvent(new Event('scroll'));
      rafQueue.flushNextFrame();
    });
    expect(onActiveHeadingChange).not.toHaveBeenCalled();
    expect(querySpy).not.toHaveBeenCalled();

    // 打开大纲抽屉后立即同步当前高亮（heading 1 在阈值 36px 内）
    act(() => {
      useWorkspaceStore.getState().setMobileDrawerOpen(true);
    });
    act(() => {
      rafQueue.flushNextFrame();
    });
    expect(onActiveHeadingChange).toHaveBeenCalledWith(1);

    // 滚动到 heading 2 跨过阈值后更新高亮
    tops[1] = -120;
    tops[2] = 20;
    act(() => {
      scrollContainer.dispatchEvent(new Event('scroll'));
      rafQueue.flushNextFrame();
    });
    expect(onActiveHeadingChange).toHaveBeenLastCalledWith(2);
  });

  it('keeps WYSIWYG scrollToHeading convergence running when mobile drawer closes', () => {
    useWorkspaceStore.setState({
      isMobile: true,
      mobileDrawerOpen: true,
      sidebarTab: 'outline',
    });

    const navRef = createRef<EditorNavigationHandle>();
    const heading2: OutlineHeading = {
      id: 'h-2',
      index: 2,
      level: 3,
      text: 'Heading 3',
      line: 5,
    };

    act(() => {
      root.render(
        <MarkdownEditorPane
          ref={navRef}
          editorKey="doc-jump-1"
          docPath="/notes/jump.md"
          docDir="/notes"
          portableMarkdown={'# Heading 1\n\n## Heading 2\n\n### Heading 3'}
          readOnly={false}
          theme="light"
          locale="zh-CN"
          isMobile
          headingsCount={3}
          onChangePortable={vi.fn()}
          onErrorNotice={vi.fn()}
          onActiveHeadingChange={vi.fn()}
        />,
      );
    });

    const scrollContainer = container.firstElementChild as HTMLDivElement;
    const h3 = scrollContainer.querySelector('h3') as HTMLElement;

    let currentScrollHeight = 3000;
    let currentH3Top = 1200;
    Object.defineProperty(scrollContainer, 'clientHeight', {
      configurable: true,
      get: () => 500,
    });
    Object.defineProperty(scrollContainer, 'scrollHeight', {
      configurable: true,
      get: () => currentScrollHeight,
    });
    vi.spyOn(scrollContainer, 'getBoundingClientRect').mockReturnValue(
      makeRect(0, 500),
    );
    vi.spyOn(h3, 'getBoundingClientRect').mockImplementation(() =>
      makeRect(currentH3Top),
    );

    // 长距离跳转：initialDelta = 1200 - 0 - 20 = 1180 > clientHeight(500)
    act(() => {
      navRef.current?.scrollToHeading(heading2);
    });
    expect(scrollContainer.scrollTop).toBe(1180);

    // 模拟移动端点击标题后自动关闭抽屉，outlineVisible 转为 false
    act(() => {
      useWorkspaceStore.getState().setMobileDrawerOpen(false);
    });

    // 模拟 content-visibility: auto 布局展开导致目标标题位置偏移 200px
    currentScrollHeight = 3200;
    currentH3Top = 220;
    act(() => {
      rafQueue.flushNextFrame();
    });
    // 若收敛被误取消，scrollTop 会停留在 1180 而不会收敛至 1380
    expect(scrollContainer.scrollTop).toBe(1380);
  });

  it('skips SourceEditor scroll-spy when hidden and preserves EditorView instance when toggling outline', () => {
    const onActiveHeadingChange = vi.fn();
    const headings: OutlineHeading[] = [
      { id: 'h-0', index: 0, level: 1, text: 'First', line: 1 },
      { id: 'h-1', index: 1, level: 2, text: 'Second', line: 3 },
      { id: 'h-2', index: 2, level: 3, text: 'Third', line: 5 },
    ];

    act(() => {
      root.render(
        <SourceEditor
          value={'# First\n\n## Second\n\n### Third'}
          readOnly={false}
          theme="light"
          isMobile
          headings={headings}
          onChange={vi.fn()}
          onActiveHeadingChange={onActiveHeadingChange}
        />,
      );
    });

    const initialCmEditor = container.querySelector('.cm-editor');
    const scroller = container.querySelector('.cm-scroller') as HTMLElement;
    expect(initialCmEditor).not.toBeNull();
    expect(scroller).not.toBeNull();

    // 大纲隐藏期间滚动不触发高亮回调
    act(() => {
      scroller.dispatchEvent(new Event('scroll'));
      rafQueue.flushNextFrame();
    });
    expect(onActiveHeadingChange).not.toHaveBeenCalled();

    // 打开大纲后立即同步高亮，且 CodeMirror EditorView 实例不被重建
    act(() => {
      useWorkspaceStore.getState().setMobileDrawerOpen(true);
    });
    act(() => {
      rafQueue.flushNextFrame();
    });
    expect(onActiveHeadingChange).toHaveBeenCalledWith(0);
    expect(container.querySelector('.cm-editor')).toBe(initialCmEditor);
  });
});
