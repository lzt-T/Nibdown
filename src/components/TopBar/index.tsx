import {
  AlertCircle,
  Check,
  ChevronDown,
  Download,
  File,
  FilePlus2,
  Folder,
  FolderOpen,
  Languages,
  Loader2,
  Monitor,
  Moon,
  MoreHorizontal,
  PanelLeft,
  Save,
  Sun,
  Upload,
} from 'lucide-react';
import { SaveControl } from '@/components/TopBar/SaveControl';
import { UpdateMenuItems } from '@/components/TopBar/UpdateMenuItems';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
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
import type { DocumentSaveStatus, EditorMode } from '@/types/document';
import type { AppLocale, ThemePreference } from '@/types/preferences';

interface TopBarProps {
  isMobile: boolean;
  docName: string | null;
  hasDocPath: boolean;
  docParentLabel?: string | null;
  /** 桌面端展示融合标签栏时隐藏重复的大号文档名 */
  hideDocTitle?: boolean;
  /** 移动端已打开标签数量（用于切换器角标） */
  openTabCount?: number;
  /** 移动端点击文档名打开已打开文档切换器 */
  onOpenTabSwitcher?: () => void;
  isDirty: boolean;
  readOnly: boolean;
  autoSave: boolean;
  saveStatus: DocumentSaveStatus;
  saveError: string | null;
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
  onToggleAutoSave: (enabled: boolean) => void;
  onSelectTheme: (theme: ThemePreference) => void;
  onSelectLocale: (locale: AppLocale) => void;
  currentVersion: string | null;
  autoCheckUpdate: boolean;
  hasUnreadUpdate: boolean;
  onCheckForUpdate: () => void;
  onToggleAutoCheckUpdate: (enabled: boolean) => void;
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

/** 晴空釉瓷顶部操作栏（桌面端内嵌浮页顶部配药丸模式切换，移动端满幅溢出收纳） */
export function TopBar({
  isMobile,
  docName,
  hasDocPath,
  docParentLabel = null,
  hideDocTitle = false,
  openTabCount = 0,
  onOpenTabSwitcher,
  isDirty,
  readOnly,
  autoSave,
  saveStatus,
  saveError,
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
  onToggleAutoSave,
  onSelectTheme,
  onSelectLocale,
  currentVersion,
  autoCheckUpdate,
  hasUnreadUpdate,
  onCheckForUpdate,
  onToggleAutoCheckUpdate,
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

  const modeSwitcher = docName ? (
    <div
      className="inline-flex h-[28px] shrink-0 items-center rounded-sm bg-segmented-track p-[2px]"
      role="tablist"
    >
      <button
        type="button"
        role="tab"
        aria-selected={editorMode === 'wysiwyg'}
        className={cn(
          'flex h-full items-center justify-center whitespace-nowrap rounded-[6px] border px-2.5 text-xs leading-none outline-none transition-[background-color,color,border-color,box-shadow] duration-150 focus-visible:ring-2 focus-visible:ring-ring/40',
          editorMode === 'wysiwyg'
            ? 'border-segmented-active-border bg-segmented-active font-medium text-foreground shadow-glaze-sm'
            : 'border-transparent bg-transparent text-muted-foreground hover:text-foreground',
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
          'flex h-full items-center justify-center whitespace-nowrap rounded-[6px] border px-2.5 text-xs leading-none outline-none transition-[background-color,color,border-color,box-shadow] duration-150 focus-visible:ring-2 focus-visible:ring-ring/40',
          editorMode === 'source'
            ? 'border-segmented-active-border bg-segmented-active font-medium text-foreground shadow-glaze-sm'
            : 'border-transparent bg-transparent text-muted-foreground hover:text-foreground',
        )}
        onClick={() => onToggleMode('source')}
      >
        {i18n.modeSource}
      </button>
    </div>
  ) : null;

  if (isMobile) {
    return (
      <header className="flex h-12 min-h-12 select-none items-center justify-between gap-1.5 border-b border-border bg-sheet px-2">
        <div className="flex min-w-0 items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={onToggleNavigation}
            aria-label={i18n.toggleSidebar}
          >
            <PanelLeft className="size-[17px]" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={onCreateNote}
            aria-label={i18n.newNote}
          >
            <FilePlus2 className="size-4" />
          </Button>

          {docName && openTabCount > 0 && onOpenTabSwitcher ? (
            <button
              type="button"
              onClick={onOpenTabSwitcher}
              aria-label={`${docName}, ${openTabCount}`}
              className="flex min-w-0 items-center gap-1.5 rounded-sm px-1.5 py-1 text-left outline-none transition-colors hover:bg-hover active:bg-active focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              <span className="max-w-[96px] truncate text-[13.5px] font-semibold">
                {docName}
              </span>
              {isDirty && (
                <span
                  className="size-[7px] shrink-0 rounded-full bg-accent-brand"
                  title={i18n.unsaved}
                  aria-label={i18n.unsaved}
                />
              )}
              <span className="shrink-0 rounded-full bg-surface px-1.5 py-0.5 text-[10.5px] font-medium leading-none tabular-nums text-muted-foreground">
                {openTabCount}
              </span>
              <ChevronDown className="size-3.5 shrink-0 text-text-muted" />
            </button>
          ) : (
            <div className="flex min-w-0 items-center gap-1.5 px-1">
              <span className="max-w-[108px] truncate text-[13.5px] font-semibold">
                {docName || i18n.appName}
              </span>
              {isDirty && (
                <span
                  className="size-[7px] shrink-0 rounded-full bg-accent-brand"
                  title={i18n.unsaved}
                  aria-label={i18n.unsaved}
                />
              )}
              {readOnly && (
                <Badge variant="secondary">{i18n.readOnlyBadge}</Badge>
              )}
            </div>
          )}
        </div>

        <div className="flex min-w-0 items-center gap-1">
          {modeSwitcher}
          {docName &&
            (autoSave && hasDocPath && !readOnly ? (
              saveStatus === 'error' ? (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={onSave}
                  className="bg-danger-soft text-destructive hover:bg-destructive/15 hover:text-destructive"
                  aria-label={`${i18n.saveFailed}: ${i18n.retrySave}`}
                >
                  <AlertCircle className="size-4" />
                </Button>
              ) : saveStatus === 'saving' ? (
                <Button
                  variant="ghost"
                  size="icon"
                  disabled
                  aria-label={i18n.saving}
                >
                  <Loader2 className="size-3.5 animate-spin text-accent-brand" />
                </Button>
              ) : isDirty ? (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={onSave}
                  aria-label={i18n.saveNow}
                >
                  <Save className="size-3.5" />
                </Button>
              ) : (
                <Button
                  variant="ghost"
                  size="icon"
                  disabled
                  aria-label={i18n.saved}
                >
                  <Check className="size-3.5" />
                </Button>
              )
            ) : (
              <Button
                size="icon"
                onClick={onSave}
                disabled={!isDirty || readOnly}
                aria-label={i18n.save}
              >
                <Save className="size-3.5" />
              </Button>
            ))}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="relative"
                aria-label={i18n.moreActions}
              >
                <MoreHorizontal className="size-4" />
                {hasUnreadUpdate && (
                  <span
                    className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-accent-brand"
                    aria-hidden="true"
                  />
                )}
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

              <DropdownMenuCheckboxItem
                checked={autoSave}
                onCheckedChange={(checked) => onToggleAutoSave(checked === true)}
              >
                <span>{i18n.autoSave}</span>
              </DropdownMenuCheckboxItem>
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

              <DropdownMenuSeparator />
              <UpdateMenuItems
                currentVersion={currentVersion}
                autoCheckUpdate={autoCheckUpdate}
                hasUnreadUpdate={hasUnreadUpdate}
                onCheckForUpdate={onCheckForUpdate}
                onToggleAutoCheckUpdate={onToggleAutoCheckUpdate}
              />
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
    );
  }

  return (
    <header className="grid h-[44px] min-h-[44px] select-none grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 border-b border-border bg-sheet px-3">
      <div className="flex min-w-0 items-center gap-1">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onToggleNavigation}
              aria-label={i18n.toggleSidebar}
            >
              <PanelLeft className="size-[16px]" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{i18n.toggleSidebar}</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onOpenFolder}
              aria-label={i18n.openFolder}
            >
              <FolderOpen className="size-[15px]" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{i18n.openFolder}</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onOpenFile}
              aria-label={i18n.openFile}
            >
              <File className="size-[15px]" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <span>{i18n.openFile}</span>
            <kbd className="rounded-[4px] bg-surface px-1 py-0.5 font-mono text-[10.5px] text-muted-foreground">
              {modKey}O
            </kbd>
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onCreateNote}
              aria-label={i18n.newNote}
            >
              <FilePlus2 className="size-[15px]" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{i18n.newNote}</TooltipContent>
        </Tooltip>

        {(!hideDocTitle || (docName && (docParentLabel || readOnly))) && (
          <>
            <span
              aria-hidden="true"
              className="mx-1 h-4 w-px shrink-0 bg-border"
            />

            <div className="flex min-w-0 flex-col justify-center">
              {!hideDocTitle && (
                <div className="flex min-w-0 items-center gap-2">
                  <span className="max-w-[240px] truncate text-[13.5px] font-semibold leading-tight text-foreground">
                    {docName || i18n.appName}
                  </span>
                  {isDirty && (
                    <span
                      className="size-[7px] shrink-0 rounded-full bg-accent-brand"
                      title={i18n.unsaved}
                      aria-label={i18n.unsaved}
                    />
                  )}
                  {readOnly && (
                    <Badge variant="secondary">{i18n.readOnlyBadge}</Badge>
                  )}
                </div>
              )}
              {hideDocTitle && docName && (
                <div className="flex min-w-0 items-center gap-2">
                  {docParentLabel && (
                    <span
                      className="flex min-w-0 max-w-[260px] items-center gap-1.5 text-[12px] leading-tight text-text-muted"
                      title={docParentLabel}
                    >
                      <Folder className="size-3.5 shrink-0 text-text-muted/80" />
                      <span className="truncate">{docParentLabel}</span>
                    </span>
                  )}
                  {readOnly && (
                    <Badge variant="secondary">{i18n.readOnlyBadge}</Badge>
                  )}
                </div>
              )}
              {!hideDocTitle && docName && docParentLabel && (
                <span className="max-w-[240px] truncate text-[11px] leading-tight text-text-muted">
                  {docParentLabel}
                </span>
              )}
            </div>
          </>
        )}
      </div>

      <div className="flex items-center justify-center">{modeSwitcher}</div>

      <div className="flex min-w-0 items-center justify-end gap-1">
        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={i18n.themeMenu}
                >
                  <ThemeIcon className="size-[15px]" />
                </Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent>{i18n.themeMenu}</TooltipContent>
          </Tooltip>
          <DropdownMenuContent
            align="end"
            onCloseAutoFocus={(event) => event.preventDefault()}
          >
            <DropdownMenuLabel>{i18n.themeMenu}</DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={theme}
              onValueChange={(value) => onSelectTheme(value as ThemePreference)}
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
                  size="sm"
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
          <DropdownMenuContent
            align="end"
            onCloseAutoFocus={(event) => event.preventDefault()}
          >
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

        {docName && (
          <SaveControl
            hasDocPath={hasDocPath}
            isDirty={isDirty}
            readOnly={readOnly}
            autoSave={autoSave}
            saveStatus={saveStatus}
            saveError={saveError}
            modKey={modKey}
            onSave={onSave}
            onToggleAutoSave={onToggleAutoSave}
          />
        )}

        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="relative"
                  aria-label={i18n.moreActions}
                >
                  <MoreHorizontal className="size-4" />
                  {hasUnreadUpdate && (
                    <span
                      className="absolute top-1 right-1 size-1.5 rounded-full bg-accent-brand"
                      aria-hidden="true"
                    />
                  )}
                </Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent>{i18n.moreActions}</TooltipContent>
          </Tooltip>
          <DropdownMenuContent
            align="end"
            className="min-w-[208px]"
            onCloseAutoFocus={(event) => event.preventDefault()}
          >
            <UpdateMenuItems
              currentVersion={currentVersion}
              autoCheckUpdate={autoCheckUpdate}
              hasUnreadUpdate={hasUnreadUpdate}
              onCheckForUpdate={onCheckForUpdate}
              onToggleAutoCheckUpdate={onToggleAutoCheckUpdate}
            />
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
