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
import { Compartment, EditorState } from '@codemirror/state';
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  keymap,
  placeholder,
} from '@codemirror/view';
import {
  createMarkdownHighlight,
  createSourceTheme,
} from '@/components/SourceEditor/theme';
import { useI18n } from '@/i18n/useI18n';
import type {
  EditorNavigationHandle,
  OutlineHeading,
} from '@/services/markdown/outline';
import type { ResolvedTheme } from '@/types/preferences';

const SOURCE_SCROLL_MARGIN_PX = 24;
const SOURCE_SCROLL_LOCK_MS = 250;

interface SourceEditorProps {
  value: string;
  readOnly: boolean;
  theme: ResolvedTheme;
  isMobile: boolean;
  headings: OutlineHeading[];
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
    onChange,
    onActiveHeadingChange,
  },
  ref,
) {
  const i18n = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const headingsRef = useRef(headings);
  headingsRef.current = headings;
  const onActiveHeadingChangeRef = useRef(onActiveHeadingChange);
  onActiveHeadingChangeRef.current = onActiveHeadingChange;
  const scrollLockUntilRef = useRef(0);
  const lastActiveIndexRef = useRef<number | null>(null);

  const notifyActiveHeading = useCallback((nextIndex: number | null) => {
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
  const initialThemeRef = useRef(theme);
  const initialMobileRef = useRef(isMobile);
  const initialReadOnlyRef = useRef(readOnly);
  const initialPlaceholderRef = useRef(i18n.sourcePlaceholder);

  const themeCompartmentRef = useRef(new Compartment());
  const highlightCompartmentRef = useRef(new Compartment());
  const readOnlyCompartmentRef = useRef(new Compartment());
  const placeholderCompartmentRef = useRef(new Compartment());

  useEffect(() => {
    const parent = containerRef.current;
    if (!parent) return;

    const isDark = initialThemeRef.current === 'dark';
    const state = EditorState.create({
      doc: initialValueRef.current,
      extensions: [
        EditorView.lineWrapping,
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
          createSourceTheme(isDark, initialMobileRef.current),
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
          if (update.docChanged) {
            onChangeRef.current(update.state.doc.toString());
          }
        }),
      ],
    });

    const view = new EditorView({ state, parent });
    viewRef.current = view;

    const scrollDom = view.scrollDOM;
    let rafId: number | null = null;
    const scheduleSync = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        syncActiveHeading(view);
      });
    };
    const releaseScrollLock = () => {
      scrollLockUntilRef.current = 0;
    };

    scrollDom.addEventListener('scroll', scheduleSync, { passive: true });
    scrollDom.addEventListener('wheel', releaseScrollLock, { passive: true });
    scrollDom.addEventListener('touchstart', releaseScrollLock, {
      passive: true,
    });
    scheduleSync();

    return () => {
      scrollDom.removeEventListener('scroll', scheduleSync);
      scrollDom.removeEventListener('wheel', releaseScrollLock);
      scrollDom.removeEventListener('touchstart', releaseScrollLock);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      view.destroy();
      viewRef.current = null;
    };
  }, [syncActiveHeading]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const rafId = window.requestAnimationFrame(() => {
      syncActiveHeading(view);
    });
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [headings, syncActiveHeading]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const isDark = theme === 'dark';
    view.dispatch({
      effects: [
        themeCompartmentRef.current.reconfigure(
          createSourceTheme(isDark, isMobile),
        ),
        highlightCompartmentRef.current.reconfigure(
          createMarkdownHighlight(isDark),
        ),
      ],
    });
  }, [theme, isMobile]);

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
    if (current === value) return;
    view.dispatch({
      changes: { from: 0, to: current.length, insert: value },
    });
  }, [value]);

  return <div ref={containerRef} className="h-full w-full overflow-hidden" />;
});
