import { memo, useLayoutEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Download,
  File,
  FilePlus2,
  Folder,
  FolderOpen,
  Loader2,
  Monitor,
  Moon,
  MoreHorizontal,
  PanelLeft,
  Save,
  Settings,
  Sun,
  Upload,
} from 'lucide-react';
import { SaveControl } from '@/components/TopBar/SaveControl';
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
  DropdownMenuShortcut,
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
import type { ThemePreference } from '@/types/preferences';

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
  hasUnreadUpdate: boolean;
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
  onOpenSettings: () => void;
}

/** 桌面顶栏基于自身实际宽度的响应密度档位 */
export type DesktopTopBarDensity = 'wide' | 'medium' | 'compact';

/** 桌面顶栏宽度档位阈值（像素） */
const TOPBAR_WIDE_MIN_WIDTH = 620;
const TOPBAR_MEDIUM_MIN_WIDTH = 440;

/** 根据桌面顶栏容器可用宽度映射布局档位，避免对称三列在窄浮页中双向重叠 */
export function resolveDesktopTopBarDensity(
  width: number,
): DesktopTopBarDensity {
  if (width >= TOPBAR_WIDE_MIN_WIDTH) return 'wide';
  if (width >= TOPBAR_MEDIUM_MIN_WIDTH) return 'medium';
  return 'compact';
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

/** 判断当前是否为 Apple 桌面平台以展示对应快捷键修饰符 */
function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /mac/i.test(navigator.platform || navigator.userAgent);
}

/** 晴空釉瓷顶部操作栏（桌面端内嵌浮页顶部配药丸模式切换，移动端满幅溢出收纳） */
export const TopBar = memo(function TopBar({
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
  hasUnreadUpdate,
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
  onOpenSettings,
}: TopBarProps) {
  const i18n = useI18n();
  const ThemeIcon = THEME_ICON_MAP[theme];
  const modKey = isMacPlatform() ? '⌘' : 'Ctrl+';
  const desktopHeaderRef = useRef<HTMLElement | null>(null);
  const [desktopDensity, setDesktopDensity] =
    useState<DesktopTopBarDensity>('wide');

  // 使用 ResizeObserver 监听桌面顶栏自身实际宽度（同时响应窗口缩放与侧栏开闭，不依赖 CSS @container）
  useLayoutEffect(() => {
    if (isMobile) return;
    const headerEl = desktopHeaderRef.current;
    if (!headerEl) return;

    const syncWidth = (width: number) => {
      if (width <= 0) return;
      const next = resolveDesktopTopBarDensity(width);
      setDesktopDensity((prev) => (prev === next ? prev : next));
    };

    syncWidth(headerEl.getBoundingClientRect().width);

    if (typeof ResizeObserver === 'undefined') {
      return;
    }

    const observer = new ResizeObserver((entries) => {
      const measuredWidth =
        entries[0]?.contentRect.width ?? headerEl.getBoundingClientRect().width;
      syncWidth(measuredWidth);
    });
    observer.observe(headerEl);

    return () => {
      observer.disconnect();
    };
  }, [isMobile]);

  const themeLabelMap: Record<ThemePreference, string> = {
    light: i18n.themeLight,
    dark: i18n.themeDark,
    system: i18n.themeSystem,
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
          'flex h-full items-center justify-center whitespace-nowrap rounded-[6px] border text-xs leading-none outline-none transition-[background-color,color,border-color,box-shadow] duration-150 focus-visible:ring-2 focus-visible:ring-ring/40',
          isMobile ? 'px-2' : 'px-2.5',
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
          'flex h-full items-center justify-center whitespace-nowrap rounded-[6px] border text-xs leading-none outline-none transition-[background-color,color,border-color,box-shadow] duration-150 focus-visible:ring-2 focus-visible:ring-ring/40',
          isMobile ? 'px-2' : 'px-2.5',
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
        <div className="flex min-w-0 flex-1 items-center gap-0.5">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onToggleNavigation}
            aria-label={i18n.toggleSidebar}
          >
            <PanelLeft className="size-[17px]" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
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
              className="flex min-w-0 items-center gap-1 rounded-sm px-1 py-1 text-left outline-none transition-colors hover:bg-hover active:bg-active focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              <span className="min-w-0 truncate text-[13.5px] font-semibold">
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
              <span className="min-w-0 truncate text-[13.5px] font-semibold">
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

        {/* 右侧固定不收缩，防止窄屏下模式切换器、保存图标与更多菜单被挤出视口 */}
        <div className="flex shrink-0 items-center gap-0.5">
          {modeSwitcher}
          {docName &&
            (autoSave && hasDocPath && !readOnly ? (
              saveStatus === 'error' ? (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={onSave}
                  className="bg-danger-soft text-destructive hover:bg-destructive/15 hover:text-destructive"
                  aria-label={`${i18n.saveFailed}: ${i18n.retrySave}`}
                >
                  <AlertCircle className="size-4" />
                </Button>
              ) : saveStatus === 'saving' ? (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  disabled
                  aria-label={i18n.saving}
                >
                  <Loader2 className="size-3.5 animate-spin text-accent-brand" />
                </Button>
              ) : isDirty ? (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={onSave}
                  aria-label={i18n.saveNow}
                >
                  <Save className="size-3.5" />
                </Button>
              ) : (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  disabled
                  aria-label={i18n.saved}
                >
                  <Check className="size-3.5" />
                </Button>
              )
            ) : (
              <Button
                size="icon-sm"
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
            <DropdownMenuContent
              align="end"
              collisionPadding={8}
              className="min-w-[196px] max-h-[calc(var(--nb-viewport-height,100dvh)-64px-var(--nb-safe-area-top)-var(--nb-safe-area-bottom))] overflow-y-auto"
            >
              <DropdownMenuItem onSelect={onImportNote}>
                <Download />
                <span>{i18n.importNote}</span>
              </DropdownMenuItem>
              <DropdownMenuItem disabled={!docName} onSelect={onExportNote}>
                <Upload />
                <span>{i18n.exportNote}</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={() => {
                  window.setTimeout(onOpenSettings, 0);
                }}
              >
                <Settings />
                <span className="flex-1">{i18n.settingsTitle}</span>
                {hasUnreadUpdate && (
                  <span
                    className="size-1.5 shrink-0 rounded-full bg-accent-brand"
                    aria-hidden="true"
                  />
                )}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
    );
  }

  const isWide = desktopDensity === 'wide';
  const isCompact = desktopDensity === 'compact';
  const showMediumMeta =
    desktopDensity === 'medium' && (!hideDocTitle || (docName !== null && readOnly));
  const showWideMeta =
    isWide && (!hideDocTitle || (docName !== null && (docParentLabel !== null || readOnly)));

  return (
    <header
      ref={desktopHeaderRef}
      data-density={desktopDensity}
      className={cn(
        'h-[44px] min-h-[44px] select-none items-center overflow-hidden border-b border-border bg-sheet',
        isWide
          ? 'grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-3 px-3'
          : isCompact
            ? 'flex justify-between gap-1.5 px-2'
            : 'flex justify-between gap-2 px-2.5',
      )}
    >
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

        {!isCompact && (
          <>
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
          </>
        )}

        {(showWideMeta || showMediumMeta) && (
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
                  {isWide && docParentLabel && (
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
              {isWide && !hideDocTitle && docName && docParentLabel && (
                <span className="max-w-[240px] truncate text-[11px] leading-tight text-text-muted">
                  {docParentLabel}
                </span>
              )}
            </div>
          </>
        )}
      </div>

      <div className="flex shrink-0 items-center justify-center">
        {modeSwitcher}
      </div>

      <div
        className={cn(
          'flex items-center justify-end gap-1',
          isWide ? 'min-w-0' : 'shrink-0',
        )}
      >
        {!isCompact && (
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
        )}

        {docName && (
          <SaveControl
            hasDocPath={hasDocPath}
            isDirty={isDirty}
            readOnly={readOnly}
            autoSave={autoSave}
            saveStatus={saveStatus}
            saveError={saveError}
            modKey={modKey}
            compact={isCompact}
            onSave={onSave}
            onToggleAutoSave={onToggleAutoSave}
          />
        )}

        {isCompact && (
          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={i18n.moreActions}
                  >
                    <MoreHorizontal className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent>{i18n.moreActions}</TooltipContent>
            </Tooltip>
            <DropdownMenuContent
              align="end"
              collisionPadding={8}
              className="min-w-[188px]"
              onCloseAutoFocus={(event) => event.preventDefault()}
            >
              <DropdownMenuItem onSelect={onOpenFolder}>
                <FolderOpen />
                <span>{i18n.openFolder}</span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onOpenFile}>
                <File />
                <span>{i18n.openFile}</span>
                <DropdownMenuShortcut>{modKey}O</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onCreateNote}>
                <FilePlus2 />
                <span>{i18n.newNote}</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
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
        )}

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              className="relative"
              onClick={onOpenSettings}
              aria-label={i18n.settingsTitle}
            >
              <Settings className="size-[15px]" />
              {hasUnreadUpdate && (
                <span
                  className="absolute top-1 right-1 size-1.5 rounded-full bg-accent-brand"
                  aria-hidden="true"
                />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <span>{i18n.settingsTitle}</span>
            <kbd className="rounded-[4px] bg-surface px-1 py-0.5 font-mono text-[10.5px] text-muted-foreground">
              {modKey},
            </kbd>
          </TooltipContent>
        </Tooltip>
      </div>
    </header>
  );
});
