import { useEffect, useState, type ReactNode } from 'react';
import {
  FolderCog,
  Info,
  PenLine,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { AboutSection } from '@/components/SettingsDialog/sections/AboutSection';
import { EditorSection } from '@/components/SettingsDialog/sections/EditorSection';
import { FilesSection } from '@/components/SettingsDialog/sections/FilesSection';
import { GeneralSection } from '@/components/SettingsDialog/sections/GeneralSection';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { useI18n } from '@/i18n/useI18n';
import { cn } from '@/lib/utils';
import type { SettingsCategory } from '@/types/preferences';

export interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isMobile: boolean;
  currentVersion: string | null;
  hasUnreadUpdate: boolean;
  onCheckForUpdate: () => void;
  onClearedRecent?: () => void;
  initialCategory?: SettingsCategory;
}

const CATEGORY_ICON_MAP = {
  general: SlidersHorizontal,
  editor: PenLine,
  files: FolderCog,
  about: Info,
} as const;

const CATEGORY_ORDER: ReadonlyArray<SettingsCategory> = [
  'general',
  'editor',
  'files',
  'about',
];

/** 响应式设置中心（桌面端居中双栏弹窗，移动端底部安全区 Sheet） */
export function SettingsDialog({
  open,
  onOpenChange,
  isMobile,
  currentVersion,
  hasUnreadUpdate,
  onCheckForUpdate,
  onClearedRecent,
  initialCategory = 'general',
}: SettingsDialogProps) {
  const i18n = useI18n();
  const [activeCategory, setActiveCategory] =
    useState<SettingsCategory>(initialCategory);

  useEffect(() => {
    if (open) {
      setActiveCategory(initialCategory);
    }
  }, [open, initialCategory]);

  const categoryLabelMap: Record<SettingsCategory, string> = {
    general: i18n.settingsCategoryGeneral,
    editor: i18n.settingsCategoryEditor,
    files: i18n.settingsCategoryFiles,
    about: i18n.settingsCategoryAbout,
  };

  const sectionRendererMap: Record<SettingsCategory, () => ReactNode> = {
    general: () => <GeneralSection />,
    editor: () => <EditorSection isMobile={isMobile} />,
    files: () => (
      <FilesSection isMobile={isMobile} onClearedRecent={onClearedRecent} />
    ),
    about: () => (
      <AboutSection
        isMobile={isMobile}
        currentVersion={currentVersion}
        hasUnreadUpdate={hasUnreadUpdate}
        onCheckForUpdate={onCheckForUpdate}
      />
    ),
  };

  const preventTouchAutoFocus = (event: Event) => {
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches
    ) {
      event.preventDefault();
    }
  };

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="bottom"
          aria-describedby={undefined}
          onOpenAutoFocus={preventTouchAutoFocus}
          onCloseAutoFocus={preventTouchAutoFocus}
          className="max-h-[min(85dvh,calc(var(--nb-viewport-height,100dvh)-var(--nb-safe-area-top)-24px))] rounded-t-[14px] bg-popover pb-[var(--nb-safe-area-bottom)]"
        >
          <div className="flex shrink-0 items-center justify-between border-b border-border px-4 py-3">
            <SheetTitle className="text-[15px] font-semibold text-foreground">
              {i18n.settingsTitle}
            </SheetTitle>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => onOpenChange(false)}
              aria-label={i18n.settingsClose}
            >
              <X className="size-4" />
            </Button>
          </div>

          <nav
            role="tablist"
            aria-label={i18n.settingsTitle}
            className="grid shrink-0 grid-cols-4 gap-1 border-b border-border bg-tray/50 px-3 py-2"
          >
            {CATEGORY_ORDER.map((category) => {
              const Icon = CATEGORY_ICON_MAP[category];
              const selected = activeCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveCategory(category)}
                  className={cn(
                    'relative flex flex-col items-center justify-center gap-1 rounded-sm px-1 py-1.5 text-[11px] leading-tight outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/40',
                    selected
                      ? 'bg-accent-soft font-medium text-accent-brand'
                      : 'text-muted-foreground hover:bg-hover hover:text-foreground',
                  )}
                >
                  <span className="relative inline-flex">
                    <Icon className="size-4 shrink-0" />
                    {category === 'about' && hasUnreadUpdate && (
                      <span
                        className="absolute -top-0.5 -right-1 size-1.5 rounded-full bg-accent-brand"
                        aria-hidden="true"
                      />
                    )}
                  </span>
                  <span className="w-full truncate text-center">
                    {categoryLabelMap[category]}
                  </span>
                </button>
              );
            })}
          </nav>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-2 pb-5">
            {sectionRendererMap[activeCategory]()}
          </div>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        closeLabel={i18n.settingsClose}
        className="h-[min(calc(100dvh-4rem),540px)] w-[min(calc(100%-2rem),700px)] max-w-none flex-row gap-0 overflow-hidden p-0"
      >
        <DialogDescription className="sr-only">
          {i18n.settingsTitle}
        </DialogDescription>

        <aside className="flex w-[184px] shrink-0 flex-col border-r border-border bg-tray/60 p-3">
          <DialogTitle className="px-2.5 pt-1 pb-3 text-[15px] font-semibold text-foreground">
            {i18n.settingsTitle}
          </DialogTitle>
          <nav
            role="tablist"
            aria-orientation="vertical"
            aria-label={i18n.settingsTitle}
            className="flex flex-col gap-0.5"
          >
            {CATEGORY_ORDER.map((category) => {
              const Icon = CATEGORY_ICON_MAP[category];
              const selected = activeCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveCategory(category)}
                  className={cn(
                    'flex items-center gap-2 rounded-sm px-2.5 py-2 text-left text-[13px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/40',
                    selected
                      ? 'bg-accent-soft font-medium text-accent-brand'
                      : 'text-muted-foreground hover:bg-hover hover:text-foreground',
                  )}
                >
                  <Icon className="size-4 shrink-0" />
                  <span className="flex-1 truncate">
                    {categoryLabelMap[category]}
                  </span>
                  {category === 'about' && hasUnreadUpdate && (
                    <span
                      className="size-1.5 shrink-0 rounded-full bg-accent-brand"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-popover">
          <div className="shrink-0 border-b border-border px-6 pt-4 pb-3 pr-12">
            <h2 className="m-0 text-[15px] font-semibold text-foreground">
              {categoryLabelMap[activeCategory]}
            </h2>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-2 pb-6">
            {sectionRendererMap[activeCategory]()}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
