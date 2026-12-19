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
import { useWorkspaceStore } from '@/stores/workspaceStore';
import type { DocumentTab } from '@/types/document';

interface MobileTabSwitcherProps {
  /** 可选受控开关状态；未传入时内部自订阅 workspaceStore，避免外层整页重渲染 */
  open?: boolean;
  tabs: DocumentTab[];
  activeTabId: string | null;
  getParentLabel: (parentDir: string) => string | null;
  /** 可选受控变更回调；未传入时直接更新 workspaceStore */
  onOpenChange?: (open: boolean) => void;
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
  const storeOpen = useWorkspaceStore((state) => state.mobileTabSwitcherOpen);
  const setStoreOpen = useWorkspaceStore(
    (state) => state.setMobileTabSwitcherOpen,
  );
  const resolvedOpen = open ?? storeOpen;
  const handleOpenChange = onOpenChange ?? setStoreOpen;

  /** 粗指针（触摸移动端）跳过自动聚焦，避免面板开闭首帧产生焦点框与滚动抖动 */
  const preventTouchAutoFocus = (event: Event) => {
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches
    ) {
      event.preventDefault();
    }
  };

  return (
    <Sheet open={resolvedOpen} onOpenChange={handleOpenChange}>
      <SheetContent
        side="bottom"
        className="max-h-[70dvh] rounded-t-sheet bg-sheet pr-[var(--nb-safe-area-right)] pb-[var(--nb-safe-area-bottom)] pl-[var(--nb-safe-area-left)]"
        onOpenAutoFocus={preventTouchAutoFocus}
        onCloseAutoFocus={preventTouchAutoFocus}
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
              handleOpenChange(false);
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
                    handleOpenChange(false);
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
