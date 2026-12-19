import {
  Download,
  FilePlus2,
  FileText,
  Languages,
  Monitor,
  Moon,
  MoreHorizontal,
  Pencil,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { DocumentOutline } from '@/components/DocumentOutline';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { useI18n } from '@/i18n/useI18n';
import { cn } from '@/lib/utils';
import { useWorkspaceStore } from '@/stores/workspaceStore';
import type { OutlineHeading } from '@/services/markdown/outline';
import type { AppLocale, ThemePreference } from '@/types/preferences';
import type { SidebarTab, WorkspaceNode } from '@/types/workspace';

/** 主题偏好与图标映射 */
const THEME_ICON_MAP = {
  light: Sun,
  dark: Moon,
  system: Monitor,
} as const;

/** 可切换的外观主题列表 */
const THEME_OPTIONS: ReadonlyArray<ThemePreference> = ['light', 'dark', 'system'];

/** 可切换的界面语言列表 */
const LOCALE_OPTIONS: ReadonlyArray<AppLocale> = ['zh-CN', 'en-US'];

interface MobileDrawerProps {
  /** 可选受控开关状态；未传入时内部自订阅 workspaceStore，避免外层整页重渲染 */
  open?: boolean;
  activeTab: SidebarTab;
  docSessionKey: string | number;
  headings: OutlineHeading[];
  activeHeadingIndex: number | null;
  workspaceRoot: string | null;
  fileTree: WorkspaceNode[];
  activeDocPath: string | null;
  hasActiveDoc: boolean;
  theme: ThemePreference;
  locale: AppLocale;
  /** 可选受控关闭回调；未传入时直接关闭 workspaceStore 中的抽屉状态 */
  onClose?: () => void;
  onSelectTab: (tab: SidebarTab) => void;
  onSelectHeading: (heading: OutlineHeading) => void;
  onSelectFile: (path: string) => void;
  onCreateNote: (parentDir: string) => void;
  onRenameEntry: (node: WorkspaceNode) => void;
  onDeleteEntry: (node: WorkspaceNode) => void;
  onImportNote: () => void;
  onExportNote: () => void;
  onSelectTheme: (theme: ThemePreference) => void;
  onSelectLocale: (locale: AppLocale) => void;
}

function flattenMarkdownNodes(nodes: WorkspaceNode[]): WorkspaceNode[] {
  const result: WorkspaceNode[] = [];
  for (const node of nodes) {
    if (node.isDir) {
      result.push(...flattenMarkdownNodes(node.children));
    } else {
      result.push(node);
    }
  }
  return result;
}

/** 移动端左侧滑出式笔记列表抽屉（适配安全区与单点更多菜单防误触） */
export function MobileDrawer({
  open,
  activeTab,
  docSessionKey,
  headings,
  activeHeadingIndex,
  workspaceRoot,
  fileTree,
  activeDocPath,
  hasActiveDoc,
  theme,
  locale,
  onClose,
  onSelectTab,
  onSelectHeading,
  onSelectFile,
  onCreateNote,
  onRenameEntry,
  onDeleteEntry,
  onImportNote,
  onExportNote,
  onSelectTheme,
  onSelectLocale,
}: MobileDrawerProps) {
  const i18n = useI18n();
  const storeOpen = useWorkspaceStore((state) => state.mobileDrawerOpen);
  const setStoreOpen = useWorkspaceStore((state) => state.setMobileDrawerOpen);
  const resolvedOpen = open ?? storeOpen;
  const handleClose = onClose ?? (() => setStoreOpen(false));
  const flatFiles = flattenMarkdownNodes(fileTree);
  const ThemeIcon = THEME_ICON_MAP[theme];

  /** 粗指针（触摸移动端）跳过自动聚焦，避免开/关抽屉首帧产生焦点框与滚动抖动 */
  const preventTouchAutoFocus = (event: Event) => {
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches
    ) {
      event.preventDefault();
    }
  };

  const themeLabelMap: Record<ThemePreference, string> = {
    light: i18n.themeLight,
    dark: i18n.themeDark,
    system: i18n.themeSystem,
  };
  const localeLabelMap: Record<AppLocale, string> = {
    'zh-CN': i18n.localeZhCN,
    'en-US': i18n.localeEnUS,
  };

  /** 先关闭菜单与抽屉再打开弹窗，规避嵌套 Overlay 的 pointer-events 锁定残留 */
  const openActionAfterClose = (action: () => void) => {
    handleClose();
    window.setTimeout(action, 0);
  };

  return (
    <Sheet
      open={resolvedOpen}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) handleClose();
      }}
    >
      <SheetContent
        side="left"
        className="pt-[var(--nb-safe-area-top)] pb-[var(--nb-safe-area-bottom)] pl-[var(--nb-safe-area-left)]"
        aria-describedby={undefined}
        onOpenAutoFocus={preventTouchAutoFocus}
        onCloseAutoFocus={preventTouchAutoFocus}
      >
        <div className="flex items-center justify-between gap-1.5 px-3 pt-2.5 pb-2">
          <SheetTitle className="truncate">
            {activeTab === 'outline' ? i18n.sidebarTabOutline : i18n.mobileNotesTitle}
          </SheetTitle>
          <div className="flex items-center gap-1">
            {activeTab === 'files' && workspaceRoot && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => openActionAfterClose(() => onCreateNote(workspaceRoot))}
                title={i18n.newNote}
                aria-label={i18n.newNote}
              >
                <FilePlus2 className="size-4" />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              onClick={handleClose}
              aria-label={i18n.cancel}
            >
              <X className="size-4" />
            </Button>
          </div>
        </div>

        <div className="px-3 pb-2">
          <div
            className="grid h-[28px] grid-cols-2 items-center rounded-sm bg-segmented-track p-[2px]"
            role="tablist"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'files'}
              className={cn(
                'flex h-full items-center justify-center whitespace-nowrap rounded-[6px] border px-2 text-xs leading-none outline-none transition-[background-color,color,border-color,box-shadow] duration-150 focus-visible:ring-2 focus-visible:ring-ring/40',
                activeTab === 'files'
                  ? 'border-segmented-active-border bg-segmented-active font-medium text-foreground shadow-glaze-sm'
                  : 'border-transparent bg-transparent text-muted-foreground hover:text-foreground',
              )}
              onClick={() => onSelectTab('files')}
            >
              {i18n.sidebarTabFiles}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'outline'}
              disabled={!hasActiveDoc}
              className={cn(
                'flex h-full items-center justify-center whitespace-nowrap rounded-[6px] border px-2 text-xs leading-none outline-none transition-[background-color,color,border-color,box-shadow] duration-150 focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-45',
                activeTab === 'outline'
                  ? 'border-segmented-active-border bg-segmented-active font-medium text-foreground shadow-glaze-sm'
                  : 'border-transparent bg-transparent text-muted-foreground hover:text-foreground disabled:hover:text-muted-foreground',
              )}
              onClick={() => onSelectTab('outline')}
            >
              {i18n.sidebarTabOutline}
            </button>
          </div>
        </div>

        {activeTab === 'outline' ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <DocumentOutline
              key={docSessionKey}
              variant="drawer"
              headings={headings}
              activeIndex={activeHeadingIndex}
              onSelectHeading={(heading) =>
                openActionAfterClose(() => onSelectHeading(heading))
              }
            />
          </div>
        ) : (
          <>
            <div className="flex items-center gap-1.5 px-3 pb-2">
              <Button
                variant="outline"
                size="sm"
                className="flex-1"
                onClick={() => openActionAfterClose(onImportNote)}
              >
                <Download className="size-3.5" />
                <span>{i18n.importNote}</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="flex-1"
                disabled={!hasActiveDoc}
                onClick={() => openActionAfterClose(onExportNote)}
              >
                <Upload className="size-3.5" />
                <span>{i18n.exportNote}</span>
              </Button>
            </div>

            <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2.5 pt-1 pb-3">
              {flatFiles.map((node) => {
                const isActive = activeDocPath === node.path;
                return (
                  <div
                    key={node.path}
                    className={cn(
                      'flex w-full items-center gap-1 rounded-sm px-2.5 py-1 text-[13px] transition-colors',
                      isActive
                        ? 'bg-accent-soft font-medium text-accent-brand'
                        : 'text-muted-foreground hover:bg-hover hover:text-foreground',
                    )}
                  >
                    <button
                      type="button"
                      className="flex min-w-0 flex-1 items-center gap-2 border-none bg-transparent py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                      onClick={() => {
                        handleClose();
                        onSelectFile(node.path);
                      }}
                    >
                      <FileText className="size-4 shrink-0" />
                      <span className="truncate">{node.name}</span>
                    </button>

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={i18n.moreActions}
                          title={i18n.moreActions}
                        >
                          <MoreHorizontal className="size-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onSelect={() => openActionAfterClose(() => onRenameEntry(node))}
                        >
                          <Pencil />
                          <span>{i18n.rename}</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          variant="destructive"
                          onSelect={() => openActionAfterClose(() => onDeleteEntry(node))}
                        >
                          <Trash2 />
                          <span>{i18n.delete}</span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {/* 抽屉底部固定偏好设置区，便于移动端一键切换外观主题与语言 */}
        <div className="shrink-0 border-t border-border px-3 py-2.5">
          <div className="flex flex-col gap-2">
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-text-muted">
                <ThemeIcon className="size-3.5 shrink-0" />
                <span>{i18n.themeMenu}</span>
              </div>
              <div
                className="grid h-[28px] grid-cols-3 items-center rounded-sm bg-segmented-track p-[2px]"
                role="radiogroup"
                aria-label={i18n.themeMenu}
              >
                {THEME_OPTIONS.map((value) => {
                  const selected = theme === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      title={themeLabelMap[value]}
                      className={cn(
                        'flex h-full min-w-0 items-center justify-center rounded-[6px] border px-1.5 text-[11.5px] leading-none outline-none transition-[background-color,color,border-color,box-shadow] duration-150 focus-visible:ring-2 focus-visible:ring-ring/40',
                        selected
                          ? 'border-segmented-active-border bg-segmented-active font-medium text-foreground shadow-glaze-sm'
                          : 'border-transparent bg-transparent text-muted-foreground hover:text-foreground',
                      )}
                      onClick={() => onSelectTheme(value)}
                    >
                      <span className="truncate">{themeLabelMap[value]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5 text-[11.5px] font-medium text-text-muted">
                <Languages className="size-3.5 shrink-0" />
                <span className="truncate">{i18n.languageMenu}</span>
              </div>
              <div
                className="grid h-[28px] shrink-0 grid-cols-2 items-center rounded-sm bg-segmented-track p-[2px]"
                role="radiogroup"
                aria-label={i18n.languageMenu}
              >
                {LOCALE_OPTIONS.map((value) => {
                  const selected = locale === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      title={localeLabelMap[value]}
                      className={cn(
                        'flex h-full items-center justify-center whitespace-nowrap rounded-[6px] border px-2 text-[11.5px] leading-none outline-none transition-[background-color,color,border-color,box-shadow] duration-150 focus-visible:ring-2 focus-visible:ring-ring/40',
                        selected
                          ? 'border-segmented-active-border bg-segmented-active font-medium text-foreground shadow-glaze-sm'
                          : 'border-transparent bg-transparent text-muted-foreground hover:text-foreground',
                      )}
                      onClick={() => onSelectLocale(value)}
                    >
                      <span>{localeLabelMap[value]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
