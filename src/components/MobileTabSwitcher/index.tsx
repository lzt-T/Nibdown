import { Lock, Plus, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet';
import { formatMessage, useI18n } from '@/i18n/useI18n';
import { cn } from '@/lib/utils';
import type { DocumentTab } from '@/types/document';

interface MobileTabSwitcherProps {
  open: boolean;
  tabs: DocumentTab[];
  activeTabId: string | null;
  getParentLabel: (parentDir: string) => string | null;
  onOpenChange: (open: boolean) => void;
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onCreateNote: () => void;
}

/** 移动端已打开文档轻量底部切换面板（替代窄屏横向标签栏） */
export function MobileTabSwitcher({
  open,
  tabs,
  activeTabId,
  getParentLabel,
  onOpenChange,
  onSelectTab,
  onCloseTab,
  onCreateNote,
}: MobileTabSwitcherProps) {
  const i18n = useI18n();

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="max-h-[70dvh] rounded-t-sheet bg-sheet pb-[env(safe-area-inset-bottom,0px)]"
      >
        <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div className="min-w-0">
            <SheetTitle className="text-[14px] font-semibold text-foreground">
              {i18n.openDocumentsTitle}
            </SheetTitle>
            <SheetDescription className="text-[11.5px] text-text-muted">
              {formatMessage(i18n.openDocumentsCount, {
                count: String(tabs.length),
              })}
            </SheetDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              onOpenChange(false);
              onCreateNote();
            }}
          >
            <Plus className="size-3.5" />
            <span>{i18n.newNote}</span>
          </Button>
        </div>

        <ul className="m-0 flex max-h-[calc(70dvh-72px)] list-none flex-col gap-1 overflow-y-auto p-2">
          {tabs.map((tab) => {
            const isActive = tab.id === activeTabId;
            const parentLabel = getParentLabel(tab.parentDir);

            return (
              <li
                key={tab.id}
                className={cn(
                  'flex min-h-[44px] items-center gap-2 rounded-sm px-2.5 py-2 transition-colors duration-150',
                  isActive
                    ? 'bg-accent-soft text-accent-brand'
                    : 'text-foreground active:bg-hover',
                )}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectTab(tab.id);
                    onOpenChange(false);
                  }}
                  className="flex min-w-0 flex-1 flex-col items-start gap-0.5 text-left outline-none"
                >
                  <span className="flex w-full min-w-0 items-center gap-1.5">
                    {tab.isDirty && (
                      <span
                        className="size-[7px] shrink-0 rounded-full bg-accent-brand"
                        aria-label={i18n.unsaved}
                      />
                    )}
                    {tab.readOnly && (
                      <Lock
                        className="size-3 shrink-0 opacity-75"
                        aria-label={i18n.readOnlyBadge}
                      />
                    )}
                    <span
                      className={cn(
                        'truncate text-[13.5px] leading-snug',
                        isActive ? 'font-semibold' : 'font-medium',
                      )}
                    >
                      {tab.name}
                    </span>
                    {tab.readOnly && (
                      <Badge variant="secondary" className="ml-auto shrink-0">
                        {i18n.readOnlyBadge}
                      </Badge>
                    )}
                  </span>
                  {parentLabel && (
                    <span
                      className={cn(
                        'truncate text-[11px] leading-tight',
                        isActive ? 'text-accent-brand/80' : 'text-text-muted',
                      )}
                    >
                      {parentLabel}
                    </span>
                  )}
                </button>

                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`${i18n.closeTab} ${tab.name}`}
                  onClick={() => onCloseTab(tab.id)}
                  className={cn(
                    isActive &&
                      'text-accent-brand hover:bg-accent-soft hover:text-accent-brand',
                  )}
                >
                  <X className="size-4" />
                </Button>
              </li>
            );
          })}
        </ul>
      </SheetContent>
    </Sheet>
  );
}
