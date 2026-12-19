import {
  Download,
  FilePlus2,
  FolderOpen,
  Languages,
  Monitor,
  Moon,
  MoreHorizontal,
  PanelLeft,
  Save,
  Sun,
  Upload,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useI18n } from '@/i18n/useI18n';
import { cn } from '@/lib/utils';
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
  onSelectTheme: (theme: ThemePreference) => void;
  onSelectLocale: (locale: AppLocale) => void;
}

const THEME_ICON_MAP = {
  light: Sun,
  dark: Moon,
  system: Monitor,
} as const;

const THEME_OPTIONS = [
  { value: 'light', icon: Sun },
  { value: 'dark', icon: Moon },
  { value: 'system', icon: Monitor },
] as const satisfies ReadonlyArray<{
  value: ThemePreference;
  icon: typeof Sun;
}>;

const LOCALE_OPTIONS: ReadonlyArray<{ value: AppLocale }> = [
  { value: 'zh-CN' },
  { value: 'en-US' },
];

/** 判断当前是否为 Apple 桌面平台以展示对应快捷键修饰符 */
function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /mac/i.test(navigator.platform || navigator.userAgent);
}

/** 顶部极简操作栏（桌面端快捷键提示与显式下拉菜单，移动端窄屏溢出收纳） */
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
  onSelectTheme,
  onSelectLocale,
}: TopBarProps) {
  const i18n = useI18n();
  const ThemeIcon = THEME_ICON_MAP[theme];
  const modKey = isMacPlatform() ? '⌘' : 'Ctrl+';

  const themeLabelMap: Record<ThemePreference, string> = {
    light: i18n.themeLight,
    dark: i18n.themeDark,
    system: i18n.themeSystem,
  };
  const localeLabelMap: Record<AppLocale, string> = {
    'zh-CN': i18n.localeZhCN,
    'en-US': i18n.localeEnUS,
  };

  return (
    <header
      className={cn(
        'flex h-12 min-h-12 select-none items-center justify-between gap-2 border-b border-border bg-surface',
        isMobile ? 'px-2' : 'px-3',
      )}
    >
      <div className="flex min-w-0 items-center gap-1.5">
        {isMobile ? (
          <Button
            variant="ghost"
            size="icon"
            onClick={onToggleNavigation}
            aria-label={i18n.toggleSidebar}
          >
            <PanelLeft className="size-[17px]" />
          </Button>
        ) : (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                onClick={onToggleNavigation}
                aria-label={i18n.toggleSidebar}
              >
                <PanelLeft className="size-[17px]" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{i18n.toggleSidebar}</TooltipContent>
          </Tooltip>
        )}

        {!isMobile && (
          <>
            <Button
              variant="ghost"
              className="px-2 font-normal"
              onClick={onOpenFolder}
              title={i18n.openFolder}
            >
              <FolderOpen className="size-[15px]" />
              <span>{i18n.openFolder}</span>
            </Button>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  className="px-2 font-normal"
                  onClick={onOpenFile}
                >
                  <span>{i18n.openFile}</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <span>{i18n.openFile}</span>
                <kbd className="rounded-[3px] bg-active px-1 py-0.5 font-mono text-[10.5px] text-muted-foreground">
                  {modKey}O
                </kbd>
              </TooltipContent>
            </Tooltip>
          </>
        )}

        {isMobile ? (
          <Button
            variant="ghost"
            size="icon"
            onClick={onCreateNote}
            aria-label={i18n.newNote}
          >
            <FilePlus2 className="size-4" />
          </Button>
        ) : (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                onClick={onCreateNote}
                aria-label={i18n.newNote}
              >
                <FilePlus2 className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{i18n.newNote}</TooltipContent>
          </Tooltip>
        )}

        <div className="flex min-w-0 items-center gap-2 px-1">
          <span
            className={cn(
              'truncate text-[13.5px] font-semibold',
              isMobile ? 'max-w-[110px]' : 'max-w-[240px]',
            )}
          >
            {docName || i18n.appName}
          </span>
          {isDirty && (
            <span
              className="size-[7px] shrink-0 rounded-full bg-accent-brand"
              title={i18n.unsaved}
              aria-label={i18n.unsaved}
            />
          )}
          {readOnly && <Badge variant="secondary">{i18n.readOnlyBadge}</Badge>}
        </div>
      </div>

      <div className="flex min-w-0 items-center gap-1.5">
        {docName && (
          <>
            <div
              className="inline-flex items-center rounded-sm bg-active p-0.5"
              role="tablist"
            >
              <button
                type="button"
                role="tab"
                aria-selected={editorMode === 'wysiwyg'}
                className={cn(
                  'rounded-[4px] border-none px-2.5 py-1 text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
                  editorMode === 'wysiwyg'
                    ? 'bg-card font-medium text-foreground shadow-paper-sm'
                    : 'bg-transparent text-muted-foreground hover:text-foreground',
                )}
                onClick={() => onToggleMode('wysiwyg')}
              >
                {i18n.modeWysiwyg}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={editorMode === 'source'}
                className={cn(
                  'rounded-[4px] border-none px-2.5 py-1 text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
                  editorMode === 'source'
                    ? 'bg-card font-medium text-foreground shadow-paper-sm'
                    : 'bg-transparent text-muted-foreground hover:text-foreground',
                )}
                onClick={() => onToggleMode('source')}
              >
                {i18n.modeSource}
              </button>
            </div>

            {isMobile ? (
              <Button
                size="icon"
                onClick={onSave}
                disabled={!isDirty || readOnly}
                aria-label={i18n.save}
              >
                <Save className="size-3.5" />
              </Button>
            ) : (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    onClick={onSave}
                    disabled={!isDirty || readOnly}
                    aria-label={i18n.save}
                  >
                    <Save className="size-3.5" />
                    <span>{i18n.save}</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  <span>{i18n.save}</span>
                  <kbd className="rounded-[3px] bg-active px-1 py-0.5 font-mono text-[10.5px] text-muted-foreground">
                    {modKey}S
                  </kbd>
                </TooltipContent>
              </Tooltip>
            )}
          </>
        )}

        {isMobile ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label={i18n.moreActions}
              >
                <MoreHorizontal className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-[172px]">
              <DropdownMenuItem onSelect={onImportNote}>
                <Download />
                <span>{i18n.importNote}</span>
              </DropdownMenuItem>
              <DropdownMenuItem disabled={!docName} onSelect={onExportNote}>
                <Upload />
                <span>{i18n.exportNote}</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />

              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <ThemeIcon />
                  <span>{i18n.themeMenu}</span>
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  <DropdownMenuRadioGroup
                    value={theme}
                    onValueChange={(value) =>
                      onSelectTheme(value as ThemePreference)
                    }
                  >
                    {THEME_OPTIONS.map(({ value, icon: Icon }) => (
                      <DropdownMenuRadioItem key={value} value={value}>
                        <Icon />
                        <span>{themeLabelMap[value]}</span>
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuSubContent>
              </DropdownMenuSub>

              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <Languages />
                  <span>{i18n.languageMenu}</span>
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  <DropdownMenuRadioGroup
                    value={locale}
                    onValueChange={(value) => onSelectLocale(value as AppLocale)}
                  >
                    {LOCALE_OPTIONS.map(({ value }) => (
                      <DropdownMenuRadioItem key={value} value={value}>
                        <span>{localeLabelMap[value]}</span>
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <>
            <DropdownMenu>
              <Tooltip>
                <TooltipTrigger asChild>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={i18n.themeMenu}
                    >
                      <ThemeIcon className="size-4" />
                    </Button>
                  </DropdownMenuTrigger>
                </TooltipTrigger>
                <TooltipContent>{i18n.themeMenu}</TooltipContent>
              </Tooltip>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>{i18n.themeMenu}</DropdownMenuLabel>
                <DropdownMenuRadioGroup
                  value={theme}
                  onValueChange={(value) =>
                    onSelectTheme(value as ThemePreference)
                  }
                >
                  {THEME_OPTIONS.map(({ value, icon: Icon }) => (
                    <DropdownMenuRadioItem key={value} value={value}>
                      <Icon />
                      <span>{themeLabelMap[value]}</span>
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <Tooltip>
                <TooltipTrigger asChild>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      className="px-2 font-normal"
                      aria-label={i18n.languageMenu}
                    >
                      <Languages className="size-[15px]" />
                      <span>{locale === 'zh-CN' ? '中文' : 'EN'}</span>
                    </Button>
                  </DropdownMenuTrigger>
                </TooltipTrigger>
                <TooltipContent>{i18n.languageMenu}</TooltipContent>
              </Tooltip>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>{i18n.languageMenu}</DropdownMenuLabel>
                <DropdownMenuRadioGroup
                  value={locale}
                  onValueChange={(value) => onSelectLocale(value as AppLocale)}
                >
                  {LOCALE_OPTIONS.map(({ value }) => (
                    <DropdownMenuRadioItem key={value} value={value}>
                      <span>{localeLabelMap[value]}</span>
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}
      </div>
    </header>
  );
}
