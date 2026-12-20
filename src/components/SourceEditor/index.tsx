import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from '@codemirror/commands';
import { markdown } from '@codemirror/lang-markdown';
import { bracketMatching, indentOnInput } from '@codemirror/language';
import {
  highlightSelectionMatches,
  search,
  searchKeymap,
} from '@codemirror/search';
import { Annotation, Compartment, EditorState } from '@codemirror/state';
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  keymap,
  lineNumbers,
  placeholder,
} from '@codemirror/view';
import {
  createMarkdownHighlight,
  createSourceTheme,
} from '@/components/SourceEditor/theme';
import { useI18n } from '@/i18n/useI18n';
import { useWorkspaceStore } from '@/stores/workspaceStore';
import type {
  EditorNavigationHandle,
  OutlineHeading,
} from '@/services/markdown/outline';
import type { EditorScrollSnapshot } from '@/types/document';
import type { ResolvedTheme } from '@/types/preferences';

const SOURCE_SCROLL_MARGIN_PX = 24;
const SOURCE_SCROLL_LOCK_MS = 250;

/** 标记由外部 props 同步触发的文档更新，避免反向触发 onChange */
const externalSyncAnnotation = Annotation.define<boolean>();

/** 将文本中的 CRLF / CR 换行符归一化为 LF，便于与 CodeMirror 内部文档比对 */
function normalizeLineEndings(text: string): string {
  return text.replace(/\r\n?/g, '\n');
}

/** 检测文本使用的换行符（保留 Windows CRLF 文件的原格式） */
function detectLineEnding(text: string): '\r\n' | '\n' {
  return text.includes('\r\n') ? '\r\n' : '\n';
}

interface SourceEditorProps {
  value: string;
  readOnly: boolean;
  theme: ResolvedTheme;
  isMobile: boolean;
  headings: OutlineHeading[];
  /** 是否为当前激活可见标签（LRU 后台保活标签静默，避免污染大纲高亮） */
  isActive?: boolean;
  /** 是否开启自动换行 */
  lineWrap?: boolean;
  /** 是否显示行号 */
  showLineNumbers?: boolean;
  initialScrollTop?: number;
  initialScrollSnapshot?: EditorScrollSnapshot | null;
  onChange: (nextValue: string) => void;
  onActiveHeadingChange?: (index: number | null) => void;
}

/** 基于 CodeMirror 6 的无框单滚动条 Markdown 源码编辑器 */
export const SourceEditor = forwardRef<
  EditorNavigationHandle,
  SourceEditorProps
>(function SourceEditor(
  {
    value,
    readOnly,
    theme,
    isMobile,
    headings,
    isActive = true,
    lineWrap = true,
    showLineNumbers = false,
    initialScrollTop = 0,
    initialScrollSnapshot = null,
    onChange,
    onActiveHeadingChange,
  },
  ref,
) {
  const i18n = useI18n();
  // 细粒度订阅大纲可见性，并通过 ref 传给 EditorView 生命周期以避免切换抽屉/侧栏重建实例
  const outlineVisible = useWorkspaceStore(
    (state) =>
      state.sidebarTab === 'outline' &&
      (state.isMobile ? state.mobileDrawerOpen : state.sidebarOpen),
  );
  const outlineVisibleRef = useRef(outlineVisible);
  outlineVisibleRef.current = outlineVisible;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const headingsRef = useRef(headings);
  headingsRef.current = headings;
  const isActiveRef = useRef(isActive);
  isActiveRef.current = isActive;
  const onActiveHeadingChangeRef = useRef(onActiveHeadingChange);
  onActiveHeadingChangeRef.current = onActiveHeadingChange;
  const scrollLockUntilRef = useRef(0);
  const pendingRestoreSnapshotRef = useRef<EditorScrollSnapshot | null>(null);
  const lastActiveIndexRef = useRef<number | null>(null);

  const notifyActiveHeading = useCallback((nextIndex: number | null) => {
    if (!isActiveRef.current) return;
    if (lastActiveIndexRef.current === nextIndex) return;
    lastActiveIndexRef.current = nextIndex;
    onActiveHeadingChangeRef.current?.(nextIndex);
  }, []);

  const syncActiveHeading = useCallback(
    (view: EditorView) => {
      if (performance.now() < scrollLockUntilRef.current) return;
      const currentHeadings = headingsRef.current;
      if (currentHeadings.length === 0) {
        notifyActiveHeading(null);
        return;
      }
      const queryTop = Math.max(
        0,
        view.scrollDOM.scrollTop + SOURCE_SCROLL_MARGIN_PX,
      );
      const block = view.lineBlockAtHeight(queryTop);
      const topLine = view.state.doc.lineAt(block.from).number;
      let activeIdx = currentHeadings[0].index;
      for (const heading of currentHeadings) {
        if (heading.line <= topLine) {
          activeIdx = heading.index;
        } else {
          break;
        }
      }
      notifyActiveHeading(activeIdx);
    },
    [notifyActiveHeading],
  );

  useImperativeHandle(
    ref,
    () => ({
      getScrollTop() {
        return (
          pendingRestoreSnapshotRef.current?.scrollTop ??
          (viewRef.current?.scrollDOM.scrollTop ?? 0)
        );
      },
      getScrollSnapshot() {
        if (pendingRestoreSnapshotRef.current) {
          return pendingRestoreSnapshotRef.current;
        }
        const view = viewRef.current;
        if (!view) return { scrollTop: 0 };
        const scrollTop = view.scrollDOM.scrollTop;
        if (scrollTop <= 0) return { scrollTop: 0 };
        const block = view.lineBlockAtHeight(scrollTop);
        const topLine = view.state.doc.lineAt(block.from).number;
        return {
          scrollTop,
          topLine,
          blockOffset: Math.max(0, scrollTop - block.top),
        };
      },
      setScrollTop(top: number) {
        const view = viewRef.current;
        if (!view) return;
        view.scrollDOM.scrollTop = Math.max(0, top);
      },
      scrollToHeading(heading: OutlineHeading) {
        const view = viewRef.current;
        if (!view) return;
        const clampedLine = Math.min(
          Math.max(1, heading.line),
          view.state.doc.lines,
        );
        const lineInfo = view.state.doc.line(clampedLine);
        scrollLockUntilRef.current = performance.now() + SOURCE_SCROLL_LOCK_MS;
        notifyActiveHeading(heading.index);
        view.dispatch({
          selection: { anchor: lineInfo.from },
          effects: EditorView.scrollIntoView(lineInfo.from, {
            y: 'start',
            yMargin: SOURCE_SCROLL_MARGIN_PX,
          }),
        });
        view.focus();
      },
    }),
    [notifyActiveHeading],
  );

  const initialValueRef = useRef(value);
  const initialScrollTopRef = useRef(initialScrollTop);
  const initialScrollSnapshotRef = useRef(initialScrollSnapshot);
  const lineEndingRef = useRef<'\r\n' | '\n'>(detectLineEnding(value));
  const initialThemeRef = useRef(theme);
  const initialMobileRef = useRef(isMobile);
  const initialReadOnlyRef = useRef(readOnly);
  const initialPlaceholderRef = useRef(i18n.sourcePlaceholder);
  const initialLineWrapRef = useRef(lineWrap);
  const initialShowLineNumbersRef = useRef(showLineNumbers);

  const themeCompartmentRef = useRef(new Compartment());
  const highlightCompartmentRef = useRef(new Compartment());
  const readOnlyCompartmentRef = useRef(new Compartment());
  const placeholderCompartmentRef = useRef(new Compartment());
  const lineWrapCompartmentRef = useRef(new Compartment());
  const lineNumbersCompartmentRef = useRef(new Compartment());

  useEffect(() => {
    const parent = containerRef.current;
    if (!parent) return;

    const isDark = initialThemeRef.current === 'dark';
    const state = EditorState.create({
      doc: initialValueRef.current,
      extensions: [
        lineWrapCompartmentRef.current.of(
          initialLineWrapRef.current ? EditorView.lineWrapping : [],
        ),
        lineNumbersCompartmentRef.current.of(
          initialShowLineNumbersRef.current ? lineNumbers() : [],
        ),
        drawSelection(),
        highlightActiveLine(),
        highlightSelectionMatches(),
        bracketMatching(),
        indentOnInput(),
        history(),
        markdown(),
        search({ top: true }),
        // 不拦截 Mod-s / Mod-o，保持宿主窗口全局保存与打开快捷键正常生效
        keymap.of([
          indentWithTab,
          ...searchKeymap,
          ...defaultKeymap,
          ...historyKeymap,
        ]),
        themeCompartmentRef.current.of(
          createSourceTheme(
            isDark,
            initialMobileRef.current,
            initialShowLineNumbersRef.current,
          ),
        ),
        highlightCompartmentRef.current.of(createMarkdownHighlight(isDark)),
        readOnlyCompartmentRef.current.of([
          EditorState.readOnly.of(initialReadOnlyRef.current),
          EditorView.editable.of(!initialReadOnlyRef.current),
        ]),
        placeholderCompartmentRef.current.of(
          placeholder(initialPlaceholderRef.current),
        ),
        EditorView.updateListener.of((update) => {
          if (
            update.docChanged &&
            !(
              update.transactions.length > 0 &&
              update.transactions.every((tr) =>
                Boolean(tr.annotation(externalSyncAnnotation)),
              )
            )
          ) {
            onChangeRef.current(
              update.state.doc.sliceString(0, undefined, lineEndingRef.current),
            );
          }
        }),
      ],
    });

    const view = new EditorView({ state, parent });
    viewRef.current = view;

    const scrollDom = view.scrollDOM;
    const releaseScrollLock = () => {
      scrollLockUntilRef.current = 0;
    };

    scrollDom.addEventListener('wheel', releaseScrollLock, { passive: true });
    scrollDom.addEventListener('touchstart', releaseScrollLock, {
      passive: true,
    });

    let restoreFinished = false;
    let restoreRafId: number | null = null;
    let settleTimer: number | null = null;
    let revealTimer: number | null = null;
    let maxTimer: number | null = null;
    let resizeObserver: ResizeObserver | null = null;

    const revealEditor = () => {
      parent.style.opacity = '';
    };

    const snapshot: EditorScrollSnapshot = initialScrollSnapshotRef.current ?? {
      scrollTop: initialScrollTopRef.current,
    };

    const cleanupRestore = (shouldSync: boolean) => {
      if (restoreFinished) return;
      restoreFinished = true;
      pendingRestoreSnapshotRef.current = null;
      revealEditor();
      if (restoreRafId !== null) {
        window.cancelAnimationFrame(restoreRafId);
        restoreRafId = null;
      }
      if (settleTimer !== null) {
        window.clearTimeout(settleTimer);
        settleTimer = null;
      }
      if (revealTimer !== null) {
        window.clearTimeout(revealTimer);
        revealTimer = null;
      }
      if (maxTimer !== null) {
        window.clearTimeout(maxTimer);
        maxTimer = null;
      }
      resizeObserver?.disconnect();
      resizeObserver = null;
      scrollDom.removeEventListener('wheel', handleRestoreInterrupt);
      scrollDom.removeEventListener('touchstart', handleRestoreInterrupt);
      scrollDom.removeEventListener('pointerdown', handleRestoreInterrupt);
      scrollDom.removeEventListener('keydown', handleRestoreInterrupt);
      scrollLockUntilRef.current = 0;
      if (shouldSync && outlineVisibleRef.current) {
        syncActiveHeading(view);
      }
    };

    const handleRestoreInterrupt = () => {
      cleanupRestore(true);
    };

    if (snapshot.scrollTop <= 0 && snapshot.topLine === undefined) {
      pendingRestoreSnapshotRef.current = null;
      revealEditor();
      scrollDom.scrollTop = 0;
    } else {
      parent.style.opacity = '0';
      pendingRestoreSnapshotRef.current = snapshot;
      scrollLockUntilRef.current = Number.POSITIVE_INFINITY;

      const resolveTargetTop = () => {
        if (snapshot.topLine !== undefined) {
          const clampedLine = Math.min(
            Math.max(1, snapshot.topLine),
            view.state.doc.lines,
          );
          const lineInfo = view.state.doc.line(clampedLine);
          const block = view.lineBlockAt(lineInfo.from);
          return block.top + (snapshot.blockOffset ?? 0);
        }
        return snapshot.scrollTop;
      };

      const applySourceScroll = () => {
        if (restoreFinished) return;
        const maxTop = Math.max(0, scrollDom.scrollHeight - scrollDom.clientHeight);
        if (maxTop <= 0) return;
        const targetTop = resolveTargetTop();
        const clamped = Math.min(maxTop, Math.max(0, targetTop));
        if (Math.abs(scrollDom.scrollTop - clamped) > 2) {
          scrollDom.scrollTop = clamped;
        }
        if (Math.abs(scrollDom.scrollTop - clamped) <= 2) {
          revealEditor();
          if (revealTimer !== null) {
            window.clearTimeout(revealTimer);
            revealTimer = null;
          }
          if (settleTimer === null) {
            settleTimer = window.setTimeout(() => {
              settleTimer = null;
              cleanupRestore(true);
            }, 120);
          }
        } else if (settleTimer !== null) {
          window.clearTimeout(settleTimer);
          settleTimer = null;
        }
      };

      const scheduleApply = () => {
        if (restoreFinished || restoreRafId !== null) return;
        restoreRafId = window.requestAnimationFrame(() => {
          restoreRafId = null;
          applySourceScroll();
        });
      };

      scrollDom.addEventListener('wheel', handleRestoreInterrupt, { passive: true });
      scrollDom.addEventListener('touchstart', handleRestoreInterrupt, { passive: true });
      scrollDom.addEventListener('pointerdown', handleRestoreInterrupt, { passive: true });
      scrollDom.addEventListener('keydown', handleRestoreInterrupt, { passive: true });

      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => {
          scheduleApply();
        });
        resizeObserver.observe(view.contentDOM);
      }

      revealTimer = window.setTimeout(() => {
        revealTimer = null;
        revealEditor();
      }, 400);

      maxTimer = window.setTimeout(() => {
        maxTimer = null;
        applySourceScroll();
        cleanupRestore(true);
      }, 800);

      scheduleApply();
    }

    return () => {
      cleanupRestore(false);
      scrollDom.removeEventListener('wheel', releaseScrollLock);
      scrollDom.removeEventListener('touchstart', releaseScrollLock);
      view.destroy();
      viewRef.current = null;
    };
  }, [syncActiveHeading]);

  // 独立于 EditorView 创建流程按需挂接 Scroll-Spy，大纲可见时立即同步当前高亮
  useEffect(() => {
    const view = viewRef.current;
    if (!view || !isActive) return;

    if (headings.length === 0) {
      lastActiveIndexRef.current = null;
      notifyActiveHeading(null);
      return;
    }
    if (!outlineVisible) return;

    lastActiveIndexRef.current = null;
    const scrollDom = view.scrollDOM;
    let rafId: number | null = null;

    const scheduleSync = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        syncActiveHeading(view);
      });
    };

    scrollDom.addEventListener('scroll', scheduleSync, { passive: true });
    scheduleSync();

    return () => {
      scrollDom.removeEventListener('scroll', scheduleSync);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [headings, isActive, outlineVisible, notifyActiveHeading, syncActiveHeading]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const isDark = theme === 'dark';
    view.dispatch({
      effects: [
        themeCompartmentRef.current.reconfigure(
          createSourceTheme(isDark, isMobile, showLineNumbers),
        ),
        highlightCompartmentRef.current.reconfigure(
          createMarkdownHighlight(isDark),
        ),
      ],
    });
  }, [theme, isMobile, showLineNumbers]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: lineWrapCompartmentRef.current.reconfigure(
        lineWrap ? EditorView.lineWrapping : [],
      ),
    });
  }, [lineWrap]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: lineNumbersCompartmentRef.current.reconfigure(
        showLineNumbers ? lineNumbers() : [],
      ),
    });
  }, [showLineNumbers]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: readOnlyCompartmentRef.current.reconfigure([
        EditorState.readOnly.of(readOnly),
        EditorView.editable.of(!readOnly),
      ]),
    });
  }, [readOnly]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: placeholderCompartmentRef.current.reconfigure(
        placeholder(i18n.sourcePlaceholder),
      ),
    });
  }, [i18n.sourcePlaceholder]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current === normalizeLineEndings(value)) return;
    lineEndingRef.current = detectLineEnding(value);
    view.dispatch({
      changes: { from: 0, to: current.length, insert: value },
      annotations: externalSyncAnnotation.of(true),
    });
  }, [value]);

  return <div ref={containerRef} className="h-full w-full overflow-hidden" />;
});
