import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  ListTree,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/i18n/useI18n';
import { cn } from '@/lib/utils';
import { useDocumentStore } from '@/stores/documentStore';
import {
  buildOutlineTreeNodes,
  getCollapseAllIndices,
  resolveVisibleActiveHeadingIndex,
  type OutlineHeading,
  type OutlineTreeNode,
} from '@/services/markdown/outline';

interface DocumentOutlineProps {
  /** 解析后的文档标题列表 */
  headings: OutlineHeading[];
  /** 显式受控高亮索引；未传入时按 activeTabId 自动细粒度订阅 documentStore */
  activeIndex?: number | null;
  /** 当前文档标签 ID，用于细粒度订阅高亮索引并避免壳层重渲染 */
  activeTabId?: string | null;
  /** 点击某一项标题时触发跳转回调 */
  onSelectHeading: (heading: OutlineHeading) => void;
  /** 展示场景：桌面侧栏自带等高对齐固定子栏，移动端抽屉仅在需要时渲染操作行 */
  variant?: 'sidebar' | 'drawer';
}

/** 复用在桌面侧栏与移动端抽屉中的可折叠文档标题大纲组件（头部固定不随列表滚动） */
export function DocumentOutline({
  headings,
  activeIndex,
  activeTabId = null,
  onSelectHeading,
  variant = 'sidebar',
}: DocumentOutlineProps) {
  const i18n = useI18n();
  const storeActiveIndex = useDocumentStore((state) =>
    activeTabId ? (state.activeHeadingByTabId[activeTabId] ?? null) : null,
  );
  const rawActiveIndex =
    activeIndex !== undefined ? activeIndex : storeActiveIndex;
  const normalizedActiveIndex =
    rawActiveIndex !== null &&
    rawActiveIndex >= 0 &&
    rawActiveIndex < headings.length
      ? rawActiveIndex
      : headings.length > 0
        ? 0
        : null;
  const [collapsedIndices, setCollapsedIndices] = useState<Set<number>>(
    () => new Set(),
  );
  const itemRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  const nodes = useMemo(() => buildOutlineTreeNodes(headings), [headings]);
  const collapseAllIndices = useMemo(
    () => getCollapseAllIndices(nodes),
    [nodes],
  );
  const rootNodes = useMemo(
    () => nodes.filter((node) => node.parentIndex === null),
    [nodes],
  );

  // 单顶级根标题被手动收起时，顶部一键按钮也视为已全部收起
  const isAllCollapsed =
    collapseAllIndices.length > 0 &&
    (collapseAllIndices.every((idx) => collapsedIndices.has(idx)) ||
      (rootNodes.length === 1 &&
        collapsedIndices.has(rootNodes[0].heading.index)));

  const visibleNodes = useMemo(() => {
    const result: OutlineTreeNode[] = [];
    const hiddenSet = new Set<number>();

    for (const node of nodes) {
      if (
        node.parentIndex !== null &&
        (collapsedIndices.has(node.parentIndex) ||
          hiddenSet.has(node.parentIndex))
      ) {
        hiddenSet.add(node.heading.index);
        continue;
      }
      result.push(node);
    }

    return result;
  }, [nodes, collapsedIndices]);

  const visibleActiveIndex = resolveVisibleActiveHeadingIndex(
    normalizedActiveIndex,
    nodes,
    collapsedIndices,
  );

  const toggleNode = (index: number) => {
    setCollapsedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  };

  const handleToggleCollapseAll = () => {
    setCollapsedIndices(isAllCollapsed ? new Set() : new Set(collapseAllIndices));
  };

  useEffect(() => {
    if (visibleActiveIndex === null) return;
    const el = itemRefs.current.get(visibleActiveIndex);
    // 仅在元素实际可见时滚入视口，避免隐藏侧栏引发无意义滚动
    if (el && el.offsetParent !== null) {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [visibleActiveIndex]);

  const toggleCollapseButton =
    collapseAllIndices.length > 0 ? (
      <Button
        variant="ghost"
        size="xs"
        className="gap-1 px-1.5 font-normal text-text-muted hover:text-foreground"
        onClick={handleToggleCollapseAll}
      >
        {isAllCollapsed ? (
          <ChevronsUpDown className="size-3.5" />
        ) : (
          <ChevronsDownUp className="size-3.5" />
        )}
        <span>
          {isAllCollapsed ? i18n.outlineExpandAll : i18n.outlineCollapseAll}
        </span>
      </Button>
    ) : null;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {variant === 'sidebar' ? (
        <div className="mx-3 flex h-[44px] shrink-0 items-center justify-between gap-1.5 border-b border-border/80 px-1">
          <span className="truncate text-xs font-medium text-text-muted">
            {i18n.outlineSectionTitle}
          </span>
          {toggleCollapseButton}
        </div>
      ) : (
        toggleCollapseButton && (
          <div className="flex shrink-0 items-center justify-end px-3 pb-1">
            {toggleCollapseButton}
          </div>
        )
      )}

      <div
        className={cn(
          'flex-1 overflow-y-auto px-2.5 pb-4',
          variant === 'sidebar' ? 'pt-2' : 'pt-1',
        )}
      >
        {headings.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center">
            <ListTree className="size-6 text-text-muted/70" strokeWidth={1.6} />
            <p className="m-0 text-[13px] font-medium text-muted-foreground">
              {i18n.outlineEmptyTitle}
            </p>
            <p className="m-0 max-w-[180px] text-xs leading-relaxed text-text-muted">
              {i18n.outlineEmptyDesc}
            </p>
          </div>
        ) : (
          <nav aria-label={i18n.outlineAriaLabel} className="flex flex-col gap-0.5">
            {visibleNodes.map((node) => {
              const { heading, hasChildren, depth } = node;
              const isActive = visibleActiveIndex === heading.index;
              const isCollapsed = collapsedIndices.has(heading.index);
              const indentPx = 8 + depth * 12;

              return (
                <div
                  key={heading.id}
                  ref={(el) => {
                    if (el) {
                      itemRefs.current.set(heading.index, el);
                    } else {
                      itemRefs.current.delete(heading.index);
                    }
                  }}
                  className={cn(
                    'flex w-full items-center gap-1 rounded-sm text-[13px] leading-snug transition-colors',
                    isActive
                      ? 'bg-accent-soft font-medium text-accent-brand'
                      : 'text-muted-foreground hover:bg-hover hover:text-foreground',
                  )}
                  style={{ paddingLeft: `${indentPx}px` }}
                >
                  {hasChildren ? (
                    <button
                      type="button"
                      aria-expanded={!isCollapsed}
                      aria-label={
                        isCollapsed
                          ? i18n.outlineExpandSection
                          : i18n.outlineCollapseSection
                      }
                      className={cn(
                        'inline-flex h-6 w-4 shrink-0 items-center justify-center rounded-[4px] border-none bg-transparent p-0 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/40',
                        isActive
                          ? 'text-accent-brand/80 hover:text-accent-brand'
                          : 'text-text-muted/80 hover:text-foreground',
                      )}
                      onClick={() => toggleNode(heading.index)}
                    >
                      <ChevronRight
                        className={cn(
                          'size-3.5 transition-transform duration-150',
                          !isCollapsed && 'rotate-90',
                        )}
                      />
                    </button>
                  ) : (
                    <span aria-hidden="true" className="inline-block w-4 shrink-0" />
                  )}

                  <button
                    type="button"
                    aria-current={isActive ? 'location' : undefined}
                    title={heading.text}
                    className="flex min-w-0 flex-1 items-center border-none bg-transparent py-1.5 pr-2 text-left text-inherit outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                    onClick={() => onSelectHeading(heading)}
                  >
                    <span className="truncate">{heading.text}</span>
                  </button>
                </div>
              );
            })}
          </nav>
        )}
      </div>
    </div>
  );
}
