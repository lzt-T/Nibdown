import {
  Download,
  FilePlus2,
  FolderOpen,
  Languages,
  Monitor,
  Moon,
  PanelLeft,
  Save,
  Sun,
  Upload,
} from 'lucide-react';
import { useI18n } from '@/i18n/useI18n';
import type { EditorMode } from '@/types/document';
import type { AppLocale, ThemePreference } from '@/types/preferences';

interface TopBarProps {
  isMobile: boolean;
  docName: string | null;
  isDirty: boolean;
  readOnly: boolean;
  editorMode: EditorMode;
  theme: ThemePreference;
  locale: AppLocale;
  onToggleNavigation: () => void;
  onOpenFolder: () => void;
  onOpenFile: () => void;
  onCreateNote: () => void;
  onImportNote: () => void;
  onExportNote: () => void;
  onToggleMode: (mode: EditorMode) => void;
  onSave: () => void;
  onCycleTheme: () => void;
  onToggleLocale: () => void;
}

const THEME_ICON_MAP = {
  light: Sun,
  dark: Moon,
  system: Monitor,
} as const;

/** 顶部极简操作栏（自适应桌面端与移动端操作） */
export function TopBar({
  isMobile,
  docName,
  isDirty,
  readOnly,
  editorMode,
  theme,
  locale,
  onToggleNavigation,
  onOpenFolder,
  onOpenFile,
  onCreateNote,
  onImportNote,
  onExportNote,
  onToggleMode,
  onSave,
  onCycleTheme,
  onToggleLocale,
}: TopBarProps) {
  const i18n = useI18n();
  const ThemeIcon = THEME_ICON_MAP[theme];
  const themeLabelMap: Record<ThemePreference, string> = {
    light: i18n.themeLight,
    dark: i18n.themeDark,
    system: i18n.themeSystem,
  };

  return (
    <header className="nb-topbar">
      <div className="nb-topbar-group">
        <button
          type="button"
          className="nb-icon-btn"
          onClick={onToggleNavigation}
          title={i18n.toggleSidebar}
          aria-label={i18n.toggleSidebar}
        >
          <PanelLeft size={17} />
        </button>

        {!isMobile && (
          <>
            <button
              type="button"
              className="nb-text-btn nb-hide-mobile"
              onClick={onOpenFolder}
              title={i18n.openFolder}
            >
              <FolderOpen size={15} />
              <span>{i18n.openFolder}</span>
            </button>
            <button
              type="button"
              className="nb-text-btn nb-hide-mobile"
              onClick={onOpenFile}
              title={i18n.openFile}
            >
              <span>{i18n.openFile}</span>
            </button>
          </>
        )}

        <button
          type="button"
          className="nb-icon-btn"
          onClick={onCreateNote}
          title={i18n.newNote}
          aria-label={i18n.newNote}
        >
          <FilePlus2 size={16} />
        </button>

        <div className="nb-doc-meta">
          <span className="nb-doc-title">{docName || i18n.appName}</span>
          {isDirty && (
            <span
              className="nb-dirty-dot"
              title={i18n.unsaved}
              aria-label={i18n.unsaved}
            />
          )}
          {readOnly && <span className="nb-badge">{i18n.readOnlyBadge}</span>}
        </div>
      </div>

      <div className="nb-topbar-group">
        {docName && (
          <>
            <div className="nb-segmented" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={editorMode === 'wysiwyg'}
                className={`nb-segmented-btn ${editorMode === 'wysiwyg' ? 'is-active' : ''}`}
                onClick={() => onToggleMode('wysiwyg')}
              >
                {i18n.modeWysiwyg}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={editorMode === 'source'}
                className={`nb-segmented-btn ${editorMode === 'source' ? 'is-active' : ''}`}
                onClick={() => onToggleMode('source')}
              >
                {i18n.modeSource}
              </button>
            </div>

            {isMobile && (
              <>
                <button
                  type="button"
                  className="nb-icon-btn"
                  onClick={onImportNote}
                  title={i18n.importNote}
                  aria-label={i18n.importNote}
                >
                  <Download size={16} />
                </button>
                <button
                  type="button"
                  className="nb-icon-btn"
                  onClick={onExportNote}
                  title={i18n.exportNote}
                  aria-label={i18n.exportNote}
                >
                  <Upload size={16} />
                </button>
              </>
            )}

            <button
              type="button"
              className="nb-text-btn nb-primary-btn"
              onClick={onSave}
              disabled={!isDirty || readOnly}
              title={i18n.save}
            >
              <Save size={14} />
              <span className="nb-hide-mobile">{i18n.save}</span>
            </button>
          </>
        )}

        <button
          type="button"
          className="nb-icon-btn"
          onClick={onCycleTheme}
          title={themeLabelMap[theme]}
          aria-label={themeLabelMap[theme]}
        >
          <ThemeIcon size={16} />
        </button>

        <button
          type="button"
          className="nb-text-btn"
          onClick={onToggleLocale}
          title="Language"
          aria-label="Language"
        >
          <Languages size={15} />
          <span className="nb-hide-mobile">
            {locale === 'zh-CN' ? '中文' : 'EN'}
          </span>
        </button>
      </div>
    </header>
  );
}
