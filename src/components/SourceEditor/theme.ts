import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { EditorView } from '@codemirror/view';
import { tags } from '@lezer/highlight';

/** 构建晴空釉瓷双主题 CodeMirror 6 外观扩展（无外框、无聚焦框、单滚动条） */
export function createSourceTheme(
  isDark: boolean,
  isMobile: boolean,
  showLineNumbers = false,
) {
  const activeLineBg = isDark
    ? 'rgba(96, 165, 250, 0.07)'
    : 'rgba(37, 99, 235, 0.045)';
  const matchBg = isDark
    ? 'rgba(96, 165, 250, 0.2)'
    : 'rgba(37, 99, 235, 0.12)';
  const btnHoverBg = isDark
    ? 'rgba(241, 245, 249, 0.08)'
    : 'rgba(15, 23, 42, 0.06)';

  return EditorView.theme(
    {
      '&': {
        height: '100%',
        backgroundColor: 'transparent',
        color: 'var(--nb-text-primary)',
        fontSize: 'var(--nb-source-font-size, 14px)',
        border: 'none',
        outline: 'none',
      },
      '&.cm-focused': {
        outline: 'none',
      },
      '.cm-scroller': {
        height: '100%',
        overflowY: 'auto',
        overflowX: 'auto',
        fontFamily:
          "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', monospace",
        lineHeight: '1.75',
      },
      '.cm-content': {
        maxWidth: isMobile ? '100%' : 'var(--nb-editor-max-width, 820px)',
        width: '100%',
        margin: showLineNumbers ? '0 auto 0 0' : '0 auto',
        padding: isMobile ? '12px 14px 40px' : '24px 32px 64px',
        caretColor: 'var(--nb-accent)',
      },
      '.cm-gutters': {
        marginLeft: 'auto',
        flexShrink: '0',
        backgroundColor: 'transparent',
        color: 'var(--nb-text-muted)',
        border: 'none',
        borderRight: '1px solid var(--nb-border-subtle)',
        paddingTop: isMobile ? '12px' : '24px',
        paddingBottom: isMobile ? '40px' : '64px',
        paddingRight: '8px',
        userSelect: 'none',
        fontVariantNumeric: 'tabular-nums',
      },
      '.cm-lineNumbers .cm-gutterElement': {
        minWidth: '28px',
        padding: '0 6px 0 8px',
        fontSize: '0.85em',
      },
      // 桌面窄窗通过媒体查询收紧源码留白，避免拖拽跨断点时重建编辑器实例
      ...(!isMobile
        ? {
            '@media (max-width: 767px)': {
              '.cm-content': {
                padding: '12px 14px 40px',
              },
              '.cm-gutters': {
                paddingTop: '12px',
                paddingBottom: '40px',
              },
            },
          }
        : {}),
      '.cm-activeLineGutter': {
        backgroundColor: activeLineBg,
        color: 'var(--nb-text-secondary)',
        borderRadius: '4px 0 0 4px',
      },
      '.cm-line': {
        padding: '0 2px',
      },
      '.cm-activeLine': {
        backgroundColor: activeLineBg,
        borderRadius: '4px',
      },
      '.cm-cursor, .cm-dropCursor': {
        borderLeftColor: 'var(--nb-accent)',
        borderLeftWidth: '2px',
      },
      '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection':
        {
          backgroundColor: 'var(--nb-selection-bg)',
        },
      '.cm-selectionMatch': {
        backgroundColor: matchBg,
        borderRadius: '2px',
      },
      '.cm-placeholder': {
        color: 'var(--nb-text-muted)',
      },
      '.cm-panels': {
        backgroundColor: 'var(--nb-bg-elevated)',
        color: 'var(--nb-text-primary)',
        borderBottom: '1px solid var(--nb-border-subtle)',
      },
      '.cm-panels.cm-panels-top': {
        borderBottom: '1px solid var(--nb-border-subtle)',
      },
      '.cm-search': {
        padding: '8px 16px',
        fontSize: '12.5px',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '6px',
        fontFamily:
          "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif",
      },
      '.cm-search br': {
        display: 'none',
      },
      '.cm-textfield': {
        backgroundColor: 'var(--nb-bg-sheet)',
        color: 'var(--nb-text-primary)',
        border: '1px solid var(--nb-border-strong)',
        borderRadius: '6px',
        padding: '4px 8px',
        fontSize: '12.5px',
        outline: 'none',
        backgroundImage: 'none',
      },
      '.cm-textfield:focus': {
        borderColor: 'var(--nb-accent)',
        boxShadow: isDark
          ? '0 0 0 2px rgba(96, 165, 250, 0.25)'
          : '0 0 0 2px rgba(37, 99, 235, 0.2)',
      },
      '.cm-button': {
        backgroundImage: 'none',
        backgroundColor: 'var(--nb-bg-surface)',
        color: 'var(--nb-text-primary)',
        border: '1px solid var(--nb-border-subtle)',
        borderRadius: '6px',
        padding: '4px 10px',
        fontSize: '12px',
        cursor: 'pointer',
      },
      '.cm-button:hover': {
        backgroundColor: btnHoverBg,
      },
      '.cm-search label': {
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        color: 'var(--nb-text-secondary)',
        fontSize: '12px',
      },
      '.cm-panel.cm-search [name=close]': {
        position: 'static',
        marginLeft: 'auto',
        backgroundColor: 'transparent',
        border: 'none',
        color: 'var(--nb-text-muted)',
        fontSize: '16px',
        lineHeight: '1',
        padding: '2px 6px',
        cursor: 'pointer',
      },
      '.cm-panel.cm-search [name=close]:hover': {
        color: 'var(--nb-text-primary)',
      },
    },
    { dark: isDark },
  );
}

/** 构建适配晴空釉瓷浅/深双主题的 Markdown 语法高亮样式 */
export function createMarkdownHighlight(isDark: boolean) {
  const style = isDark
    ? HighlightStyle.define([
        { tag: tags.heading, color: '#f8fafc', fontWeight: '700' },
        { tag: tags.heading1, fontSize: '1.2em' },
        { tag: tags.heading2, fontSize: '1.12em' },
        { tag: tags.strong, color: '#f8fafc', fontWeight: '700' },
        { tag: tags.emphasis, fontStyle: 'italic' },
        {
          tag: tags.strikethrough,
          color: '#64748b',
          textDecoration: 'line-through',
        },
        {
          tag: [tags.processingInstruction, tags.meta, tags.punctuation],
          color: '#64748b',
        },
        { tag: tags.link, color: '#60a5fa', textDecoration: 'underline' },
        { tag: tags.url, color: '#93c5fd' },
        { tag: tags.monospace, color: '#5eead4' },
        { tag: tags.quote, color: '#94a3b8' },
        { tag: tags.keyword, color: '#93c5fd' },
        { tag: tags.string, color: '#5eead4' },
        { tag: tags.comment, color: '#64748b' },
      ])
    : HighlightStyle.define([
        { tag: tags.heading, color: '#0f172a', fontWeight: '700' },
        { tag: tags.heading1, fontSize: '1.2em' },
        { tag: tags.heading2, fontSize: '1.12em' },
        { tag: tags.strong, color: '#111827', fontWeight: '700' },
        { tag: tags.emphasis, fontStyle: 'italic' },
        {
          tag: tags.strikethrough,
          color: '#6b7280',
          textDecoration: 'line-through',
        },
        {
          tag: [tags.processingInstruction, tags.meta, tags.punctuation],
          color: '#64748b',
        },
        { tag: tags.link, color: '#2563eb', textDecoration: 'underline' },
        { tag: tags.url, color: '#476899' },
        { tag: tags.monospace, color: '#0f766e' },
        { tag: tags.quote, color: '#4b5563' },
        { tag: tags.keyword, color: '#1d4ed8' },
        { tag: tags.string, color: '#0f766e' },
        { tag: tags.comment, color: '#6b7280' },
      ]);

  return syntaxHighlighting(style);
}
