import { useEffect, useRef } from 'react';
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
import type { ResolvedTheme } from '@/types/preferences';

interface SourceEditorProps {
  value: string;
  readOnly: boolean;
  theme: ResolvedTheme;
  isMobile: boolean;
  onChange: (nextValue: string) => void;
}

/** 基于 CodeMirror 6 的无框单滚动条 Markdown 源码编辑器 */
export function SourceEditor({
  value,
  readOnly,
  theme,
  isMobile,
  onChange,
}: SourceEditorProps) {
  const i18n = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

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

    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, []);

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
}
