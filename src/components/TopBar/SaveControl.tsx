import { AlertCircle, Check, ChevronDown, Loader2, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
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
import type { DocumentSaveStatus } from '@/types/document';

interface SaveControlProps {
  hasDocPath: boolean;
  isDirty: boolean;
  readOnly: boolean;
  autoSave: boolean;
  saveStatus: DocumentSaveStatus;
  saveError: string | null;
  modKey: string;
  /** 桌面极窄顶栏下以纯图标紧凑态展示 */
  compact?: boolean;
  onSave: () => void;
  onToggleAutoSave: (enabled: boolean) => void;
}

/** 桌面端顶栏保存状态与自动保存开关组合控件 */
export function SaveControl({
  hasDocPath,
  isDirty,
  readOnly,
  autoSave,
  saveStatus,
  saveError,
  modKey,
  compact = false,
  onSave,
  onToggleAutoSave,
}: SaveControlProps) {
  const i18n = useI18n();
  const isAutoStatusMode = autoSave && hasDocPath && !readOnly;
  const canSaveNow = !readOnly && (isDirty || !hasDocPath);

  const menuContent = (
    <DropdownMenuContent
      align="end"
      className="min-w-[172px]"
      onCloseAutoFocus={(event) => event.preventDefault()}
    >
      <DropdownMenuItem disabled={!canSaveNow} onSelect={onSave}>
        <Save />
        <span>{i18n.saveNow}</span>
        <DropdownMenuShortcut>{modKey}S</DropdownMenuShortcut>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuCheckboxItem
        checked={autoSave}
        onCheckedChange={(checked) => onToggleAutoSave(checked === true)}
      >
        <span>{i18n.autoSave}</span>
      </DropdownMenuCheckboxItem>
    </DropdownMenuContent>
  );

  // 桌面极窄顶栏紧凑态：仅保留状态图标触发器，下拉菜单内保留立即保存/重试与自动保存开关
  if (compact) {
    if (isAutoStatusMode && saveStatus === 'error') {
      return (
        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="bg-danger-soft text-destructive hover:bg-destructive/15 hover:text-destructive"
                  aria-label={`${i18n.saveFailed}: ${i18n.retrySave}`}
                >
                  <AlertCircle className="size-3.5" />
                </Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent>
              <span>{saveError || i18n.saveFailed}</span>
            </TooltipContent>
          </Tooltip>
          {menuContent}
        </DropdownMenu>
      );
    }

    if (isAutoStatusMode) {
      const statusIcon =
        saveStatus === 'saving' ? (
          <Loader2 className="size-3.5 animate-spin text-accent-brand" />
        ) : isDirty ? (
          <Save className="size-3.5 text-muted-foreground" />
        ) : (
          <Check className="size-3.5 text-muted-foreground" />
        );
      const statusLabel =
        saveStatus === 'saving'
          ? i18n.saving
          : isDirty
            ? i18n.unsaved
            : i18n.saved;

      return (
        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={statusLabel}
                >
                  {statusIcon}
                </Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent>{statusLabel}</TooltipContent>
          </Tooltip>
          {menuContent}
        </DropdownMenu>
      );
    }

    return (
      <DropdownMenu>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <Button
                variant={isDirty && !readOnly ? 'default' : 'ghost'}
                size="icon-sm"
                aria-label={i18n.save}
              >
                <Save className="size-3.5" />
              </Button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent>
            <span>{i18n.save}</span>
            <kbd className="rounded-[4px] bg-surface px-1 py-0.5 font-mono text-[10.5px] text-muted-foreground">
              {modKey}S
            </kbd>
          </TooltipContent>
        </Tooltip>
        {menuContent}
      </DropdownMenu>
    );
  }

  // 自动保存开启且已落盘可写：失败态展示柔红分裂重试控件，常规态展示轻量状态下拉
  if (isAutoStatusMode) {
    if (saveStatus === 'error') {
      return (
        <DropdownMenu>
          <div className="inline-flex h-7 shrink-0 items-stretch overflow-hidden rounded-sm border border-destructive/25 bg-danger-soft text-destructive">
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={onSave}
                  className="inline-flex items-center gap-1.5 px-2.5 text-xs font-medium outline-none transition-colors hover:bg-destructive/15 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-destructive/40"
                  aria-label={`${i18n.saveFailed}: ${i18n.retrySave}`}
                >
                  <AlertCircle className="size-3.5 shrink-0" />
                  <span>{i18n.retrySave}</span>
                </button>
              </TooltipTrigger>
              <TooltipContent>
                <span>{saveError || i18n.saveFailed}</span>
              </TooltipContent>
            </Tooltip>
            <span
              aria-hidden="true"
              className="my-1.5 w-px shrink-0 bg-destructive/20"
            />
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="inline-flex w-7 items-center justify-center outline-none transition-colors hover:bg-destructive/15 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-destructive/40"
                aria-label={i18n.moreActions}
              >
                <ChevronDown className="size-3.5" />
              </button>
            </DropdownMenuTrigger>
          </div>
          {menuContent}
        </DropdownMenu>
      );
    }

    const statusIcon =
      saveStatus === 'saving' ? (
        <Loader2 className="size-3.5 animate-spin text-accent-brand" />
      ) : isDirty ? (
        <Save className="size-3.5 text-muted-foreground" />
      ) : (
        <Check className="size-3.5 text-muted-foreground" />
      );
    const statusLabel =
      saveStatus === 'saving'
        ? i18n.saving
        : isDirty
          ? i18n.unsaved
          : i18n.saved;

    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            className="h-7 gap-1.5 rounded-sm border border-transparent px-2 text-muted-foreground hover:border-border hover:bg-surface hover:text-foreground"
            aria-label={statusLabel}
          >
            {statusIcon}
            <span className="text-xs font-medium">{statusLabel}</span>
            <ChevronDown className="size-3 text-text-muted" />
          </Button>
        </DropdownMenuTrigger>
        {menuContent}
      </DropdownMenu>
    );
  }

  // 手动模式、未命名文档或只读文档：保留钴蓝主分裂按钮，右侧箭头始终可切换自动保存
  return (
    <DropdownMenu>
      <div className="inline-flex h-7 shrink-0 items-stretch overflow-hidden rounded-sm shadow-glaze-sm">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              onClick={onSave}
              disabled={!isDirty || readOnly}
              aria-label={i18n.save}
              className="h-full rounded-none border-0 pr-2 pl-2.5 text-xs shadow-none focus-visible:ring-inset focus-visible:ring-offset-0"
            >
              <Save className="size-3.5" />
              <span>{i18n.save}</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <span>{i18n.save}</span>
            <kbd className="rounded-[4px] bg-surface px-1 py-0.5 font-mono text-[10.5px] text-muted-foreground">
              {modKey}S
            </kbd>
          </TooltipContent>
        </Tooltip>
        <span
          aria-hidden="true"
          className={cn(
            'w-px shrink-0',
            !isDirty || readOnly
              ? 'bg-primary/25'
              : 'bg-primary-foreground/25',
          )}
        />
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className={cn(
              'inline-flex h-full w-7 items-center justify-center outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40',
              !isDirty || readOnly
                ? 'bg-primary/45 text-primary-foreground hover:bg-primary/65'
                : 'bg-primary text-primary-foreground hover:bg-accent-brand-hover',
            )}
            aria-label={i18n.moreActions}
          >
            <ChevronDown className="size-3.5" />
          </button>
        </DropdownMenuTrigger>
      </div>
      {menuContent}
    </DropdownMenu>
  );
}
