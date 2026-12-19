import {
  useEffect,
  useRef,
  useState,
  type DragEvent,
  type WheelEvent,
} from 'react';
import { ChevronDown, Lock, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useI18n } from '@/i18n/useI18n';
import { cn } from '@/lib/utils';
import type { DocumentTab } from '@/types/document';

interface DocumentTabBarProps {
  tabs: DocumentTab[];
  activeTabId: string | null;
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onCloseOtherTabs: (tabId: string) => void;
  onCloseTabsToRight: (tabId: string) => void;
  onCloseAllTabs: () => void;
  onReorderTabs: (fromId: string, toId: string) => void;
  onCreateNote: () => void;
}

/** 桌面端托盘顶层融合标签栏（激活标签无缝衔接下方浮页，含拖拽重排、右键批量关闭与溢出速查） */
export function DocumentTabBar({
  tabs,
  activeTabId,
  onSelectTab,
  onCloseTab,
  onCloseOtherTabs,
  onCloseTabsToRight,
  onCloseAllTabs,
  onReorderTabs,
  onCreateNote,
}: DocumentTabBarProps) {
  const i18n = useI18n();
  const stripRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const [hoveredTabId, setHoveredTabId] = useState<string | null>(null);
  const isFirstTabActive = tabs[0]?.id === activeTabId;

  // 激活标签变化时自动滚入可见区域，避免溢出时丢失焦点感知
  useEffect(() => {
    if (!activeTabId) return;
    const node = tabRefs.current.get(activeTabId);
    if (node && typeof node.scrollIntoView === 'function') {
      node.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, [activeTabId, tabs.length]);

  const handleWheel = (event: WheelEvent<HTMLDivElement>) => {
    const strip = stripRef.current;
    if (!strip || strip.scrollWidth <= strip.clientWidth) return;
    if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
      strip.scrollLeft += event.deltaY;
    }
  };

  const handleDragStart = (event: DragEvent<HTMLDivElement>, tabId: string) => {
    setDraggingId(tabId);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', tabId);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>, tabId: string) => {
    if (!draggingId || draggingId === tabId) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    if (dropTargetId !== tabId) {
      setDropTargetId(tabId);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>, targetId: string) => {
    event.preventDefault();
    const sourceId = draggingId || event.dataTransfer.getData('text/plain');
    if (sourceId && sourceId !== targetId) {
      onReorderTabs(sourceId, targetId);
    }
    setDraggingId(null);
    setDropTargetId(null);
  };

  const handleDragEnd = () => {
    setDraggingId(null);
    setDropTargetId(null);
  };

  return (
    <div
      className="relative z-10 -mb-px flex h-[38px] min-h-[38px] select-none items-end gap-1 pr-1"
      role="tablist"
      aria-label={i18n.tabBarAriaLabel}
    >
      <div
        ref={stripRef}
        onWheel={handleWheel}
        className={cn(
          'nb-tab-strip flex min-w-0 flex-1 items-end gap-0.5 overflow-x-auto overflow-y-hidden',
          isFirstTabActive ? 'pl-0' : 'pl-2',
        )}
      >
        {tabs.map((tab, index) => {
          const isActive = tab.id === activeTabId;
          const nextTab = tabs[index + 1];
          const showTrailingDivider =
            !isActive &&
            nextTab &&
            nextTab.id !== activeTabId &&
            hoveredTabId !== tab.id &&
            hoveredTabId !== nextTab.id;
          const isDragging = draggingId === tab.id;
          const isDropTarget = dropTargetId === tab.id && draggingId !== tab.id;
          const hasRightTabs = index < tabs.length - 1;
          const hasOtherTabs = tabs.length > 1;

          return (
            <div key={tab.id} className="flex shrink-0 items-end">
              <ContextMenu>
                <ContextMenuTrigger asChild>
                  <div
                    ref={(el) => {
                      if (el) {
                        tabRefs.current.set(tab.id, el);
                      } else {
                        tabRefs.current.delete(tab.id);
                      }
                    }}
                    role="tab"
                    tabIndex={isActive ? 0 : -1}
                    aria-selected={isActive}
                    draggable
                    title={tab.path ?? tab.name}
                    onClick={() => onSelectTab(tab.id)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        onSelectTab(tab.id);
                      }
                    }}
                    onMouseEnter={() => setHoveredTabId(tab.id)}
                    onMouseLeave={() =>
                      setHoveredTabId((prev) => (prev === tab.id ? null : prev))
                    }
                    onMouseDown={(event) => {
                      // 阻止中键按下时触发浏览器的自动滚屏光标
                      if (event.button === 1) event.preventDefault();
                    }}
                    onAuxClick={(event) => {
                      if (event.button === 1) {
                        event.preventDefault();
                        onCloseTab(tab.id);
                      }
                    }}
                    onDragStart={(event) => handleDragStart(event, tab.id)}
                    onDragOver={(event) => handleDragOver(event, tab.id)}
                    onDrop={(event) => handleDrop(event, tab.id)}
                    onDragEnd={handleDragEnd}
                    className={cn(
                      'group relative flex max-w-[200px] min-w-[78px] cursor-pointer items-center gap-1 pl-3 pr-2 outline-none transition-[background-color,color,border-color] duration-150 focus-visible:ring-2 focus-visible:ring-ring/40',
                      isActive
                        ? 'h-[35px] rounded-t-[10px] border border-b-0 border-border bg-sheet font-medium text-foreground'
                        : 'mb-[6px] h-[28px] rounded-[8px] border border-transparent text-muted-foreground hover:bg-hover hover:text-foreground',
                      isDragging && 'opacity-50',
                      isDropTarget && 'border-l-2 border-l-accent-brand',
                    )}
                  >
                    {tab.readOnly && (
                      <Lock
                        className="size-3 shrink-0 text-text-muted"
                        aria-label={i18n.readOnlyBadge}
                      />
                    )}
                    <span className="min-w-0 flex-1 truncate text-[12.5px] leading-[1.4]">
                      {tab.name}
                    </span>

                    <span className="relative flex size-[18px] shrink-0 items-center justify-center">
                      {tab.isDirty && (
                        <span
                          className={cn(
                            'size-[6.5px] rounded-full bg-accent-brand transition-opacity duration-150 group-hover:opacity-0',
                          )}
                          aria-label={i18n.unsaved}
                          title={i18n.unsaved}
                        />
                      )}
                      <button
                        type="button"
                        tabIndex={-1}
                        aria-label={`${i18n.closeTab} ${tab.name}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          onCloseTab(tab.id);
                        }}
                        className={cn(
                          'absolute inset-0 flex items-center justify-center rounded-[5px] text-text-muted transition-[opacity,background-color,color] duration-150 hover:bg-active hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring/50',
                          tab.isDirty
                            ? 'opacity-0 group-hover:opacity-100'
                            : isActive
                              ? 'opacity-70 hover:opacity-100'
                              : 'opacity-0 group-hover:opacity-100',
                        )}
                      >
                        <X className="size-3" />
                      </button>
                    </span>
                  </div>
                </ContextMenuTrigger>
                <ContextMenuContent className="min-w-[152px]">
                  <ContextMenuItem onSelect={() => onCloseTab(tab.id)}>
                    <span>{i18n.closeTab}</span>
                  </ContextMenuItem>
                  <ContextMenuItem
                    disabled={!hasOtherTabs}
                    onSelect={() => onCloseOtherTabs(tab.id)}
                  >
                    <span>{i18n.closeOtherTabs}</span>
                  </ContextMenuItem>
                  <ContextMenuItem
                    disabled={!hasRightTabs}
                    onSelect={() => onCloseTabsToRight(tab.id)}
                  >
                    <span>{i18n.closeTabsToRight}</span>
                  </ContextMenuItem>
                  <ContextMenuSeparator />
                  <ContextMenuItem
                    variant="destructive"
                    onSelect={onCloseAllTabs}
                  >
                    <span>{i18n.closeAllTabs}</span>
                  </ContextMenuItem>
                </ContextMenuContent>
              </ContextMenu>

              {nextTab && (
                <span
                  aria-hidden="true"
                  className={cn(
                    'mx-0.5 mb-[14px] h-3 w-px shrink-0 bg-border transition-opacity duration-150',
                    showTrailingDivider ? 'opacity-100' : 'opacity-0',
                  )}
                />
              )}
            </div>
          );
        })}
      </div>

      {/* 右侧固定操作区：已打开文档列表与新建标签，不随横向滚动移出视口 */}
      <div className="mb-[6px] flex h-[28px] shrink-0 items-center gap-0.5 pl-1">
        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={i18n.openTabsList}
                >
                  <ChevronDown className="size-3.5" />
                </Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent>{i18n.openTabsList}</TooltipContent>
          </Tooltip>
          <DropdownMenuContent
            align="end"
            className="max-h-[320px] min-w-[220px] max-w-[300px] overflow-y-auto"
            onCloseAutoFocus={(event) => event.preventDefault()}
          >
            <DropdownMenuLabel className="flex items-center justify-between gap-2">
              <span>{i18n.openDocumentsTitle}</span>
              <span className="font-normal tabular-nums text-text-muted">
                {tabs.length}
              </span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {tabs.map((tab) => {
              const isActive = tab.id === activeTabId;
              return (
                <DropdownMenuItem
                  key={tab.id}
                  onSelect={() => onSelectTab(tab.id)}
                  className={cn(
                    'flex items-center justify-between gap-2 pr-1.5',
                    isActive && 'bg-accent-soft text-accent-brand data-[highlighted]:bg-accent-soft data-[highlighted]:text-accent-brand',
                  )}
                >
                  <span className="flex min-w-0 flex-1 items-center gap-1.5">
                    {tab.isDirty && (
                      <span
                        className="size-1.5 shrink-0 rounded-full bg-accent-brand"
                        aria-hidden="true"
                      />
                    )}
                    {tab.readOnly && (
                      <Lock className="size-3 shrink-0 opacity-70" />
                    )}
                    <span className="truncate text-[12.5px]">{tab.name}</span>
                  </span>
                  <button
                    type="button"
                    aria-label={`${i18n.closeTab} ${tab.name}`}
                    onPointerDown={(event) => {
                      event.stopPropagation();
                    }}
                    onClick={(event) => {
                      event.stopPropagation();
                      event.preventDefault();
                      onCloseTab(tab.id);
                    }}
                    className="flex size-5 shrink-0 items-center justify-center rounded-[4px] text-text-muted hover:bg-active hover:text-foreground"
                  >
                    <X className="size-3" />
                  </button>
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onCreateNote}
              aria-label={i18n.newNote}
            >
              <Plus className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{i18n.newNote}</TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
}
