import {
  forwardRef,
  memo,
  type MouseEvent as ReactMouseEvent,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react';
import { MilkdownEditor } from 'zt-react-milkdown';
import 'zt-react-milkdown/style.css';
import '@/styles/editor-overrides.css';
import { useI18n } from '@/i18n/useI18n';
import { cn } from '@/lib/utils';
import {
  buildDefaultPreviewUri,
  toPortableMarkdown,
  toPreviewMarkdown,
} from '@/services/markdown/imagePathMapper';
import type {
  EditorNavigationHandle,
  OutlineHeading,
} from '@/services/markdown/outline';
import { tauriStorageAdapter } from '@/services/storage/tauriStorageAdapter';
import { useWorkspaceStore } from '@/stores/workspaceStore';
import type { EditorScrollSnapshot } from '@/types/document';
import type { AppLocale, ResolvedTheme } from '@/types/preferences';

const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024;
const ALLOWED_IMAGE_EXT = /\.(png|jpe?g|gif|webp|svg|avif|bmp)$/i;
/** 编辑器内部已有独立交互行为的区域，两侧留白点击代理需跳过这些目标 */
const EDITOR_INTERACTIVE_SELECTOR =
  '.ProseMirror, .zt-md-content-portal, .zt-md-portal, .zt-md-search-panel, .zt-md-header, .zt-md-error';
/** 标题跳转后顶部呼吸间距与 Scroll-Spy 触发阈值（像素） */
const HEADING_SCROLL_OFFSET_PX = 20;
const HEADING_SPY_THRESHOLD_PX = 36;
/** 跳转收束后的宽限锁定时间，防止异步滚动事件闪烁高亮 */
const POST_JUMP_SCROLL_LOCK_MS = 180;
/** 短距离平滑滚动等待收束的上限时间 */
const SMOOTH_SCROLL_MAX_SETTLE_MS = 650;
/** 应对 content-visibility: auto 布局展开的最大多帧收敛次数 */
const MAX_CONVERGENCE_FRAMES = 24;
const JUMP_POSITION_TOLERANCE_PX = 2;

/** 获取 WYSIWYG 正文中的真实标题 DOM 节点（排除代码块内部元素） */
function getEditorHeadingElements(container: HTMLElement): HTMLElement[] {
  const nodes = container.querySelectorAll<HTMLElement>(
    '.ProseMirror h1, .ProseMirror h2, .ProseMirror h3, .ProseMirror h4, .ProseMirror h5, .ProseMirror h6',
  );
  return Array.from(nodes).filter(
    (el) => !el.closest('pre, .zt-md-code-block'),
  );
}

interface MarkdownEditorPaneProps {
  editorKey: string;
  docPath: string | null;
  docDir: string;
  portableMarkdown: string;
  readOnly: boolean;
  theme: ResolvedTheme;
  locale: AppLocale;
  isMobile: boolean;
  headingsCount: number;
  /** 是否为当前激活可见标签（LRU 后台保活标签静默，避免污染大纲高亮） */
  isActive?: boolean;
  initialScrollTop?: number;
  initialScrollSnapshot?: EditorScrollSnapshot | null;
  onChangePortable: (nextPortableMarkdown: string) => void;
  onErrorNotice: (message: string) => void;
  onActiveHeadingChange?: (index: number | null) => void;
  /** 编辑发生原生输入时通知外层记录最近输入时间，避免切标签丢失防抖内文本 */
  onRecentInput?: () => void;
}

/** 集成 `zt-react-milkdown` 的所见即所得编辑面板（memo 隔离外壳无关重渲染） */
const MarkdownEditorPaneBase = forwardRef<
  EditorNavigationHandle,
  MarkdownEditorPaneProps
>(function MarkdownEditorPane(
  {
    editorKey,
    docPath,
    docDir,
    portableMarkdown,
    readOnly,
    theme,
    locale,
    isMobile,
    headingsCount,
    isActive = true,
    initialScrollTop = 0,
    initialScrollSnapshot = null,
    onChangePortable,
    onErrorNotice,
    onActiveHeadingChange,
    onRecentInput,
  },
  ref,
) {
  const i18n = useI18n();
  // 仅在大纲视图实际可见时激活 Scroll-Spy；默认 files 页签下开关移动抽屉返回值恒为 false
  const outlineVisible = useWorkspaceStore(
    (state) =>
      state.sidebarTab === 'outline' &&
      (state.isMobile ? state.mobileDrawerOpen : state.sidebarOpen),
  );
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const scrollLockUntilRef = useRef(0);
  const cancelJumpRef = useRef<(() => void) | null>(null);
  const pendingRestoreSnapshotRef = useRef<EditorScrollSnapshot | null>(null);
  const lastActiveIndexRef = useRef<number | null>(null);
  const isActiveRef = useRef(isActive);
  isActiveRef.current = isActive;
  const onActiveHeadingChangeRef = useRef(onActiveHeadingChange);
  onActiveHeadingChangeRef.current = onActiveHeadingChange;
  const docPathRef = useRef(docPath);
  docPathRef.current = docPath;
  const docDirRef = useRef(docDir);
  docDirRef.current = docDir;
  const onErrorRef = useRef(onErrorNotice);
  onErrorRef.current = onErrorNotice;
  const i18nRef = useRef(i18n);
  i18nRef.current = i18n;

  const notifyActiveHeading = useCallback((nextIndex: number | null) => {
    if (!isActiveRef.current) return;
    if (lastActiveIndexRef.current === nextIndex) return;
    lastActiveIndexRef.current = nextIndex;
    onActiveHeadingChangeRef.current?.(nextIndex);
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      getScrollTop() {
        // 异步恢复未收口前返回目标位置，避免快速切走时用 0 覆盖原阅读位置
        return (
          pendingRestoreSnapshotRef.current?.scrollTop ??
          (scrollContainerRef.current?.scrollTop ?? 0)
        );
      },
      getScrollSnapshot() {
        // 异步恢复未收口前原样返回目标锚点，防止快切把原阅读位置洗回顶部
        if (pendingRestoreSnapshotRef.current) {
          return pendingRestoreSnapshotRef.current;
        }
        const container = scrollContainerRef.current;
        if (!container) return { scrollTop: 0 };
        const scrollTop = container.scrollTop;
        if (scrollTop <= 0) return { scrollTop: 0 };

        const proseEl = container.querySelector('.ProseMirror');
        if (!proseEl || proseEl.children.length === 0) {
          return { scrollTop };
        }
        const containerTop = container.getBoundingClientRect().top;
        for (let i = 0; i < proseEl.children.length; i += 1) {
          const rect = proseEl.children[i].getBoundingClientRect();
          if (rect.bottom > containerTop + 1) {
            return {
              scrollTop,
              blockIndex: i,
              blockOffset: Math.max(0, containerTop - rect.top),
            };
          }
        }
        return { scrollTop };
      },
      setScrollTop(top: number) {
        const container = scrollContainerRef.current;
        if (!container) return;
        container.scrollTop = Math.max(0, top);
      },
      scrollToHeading(heading: OutlineHeading) {
        cancelJumpRef.current?.();
        const container = scrollContainerRef.current;
        if (!container) return;
        const headingEls = getEditorHeadingElements(container);
        const target = headingEls[heading.index];
        if (!target) return;

        // 跳转期间全程锁定 Scroll-Spy，避免中途经过其他标题时高亮闪烁
        scrollLockUntilRef.current = Number.POSITIVE_INFINITY;
        notifyActiveHeading(heading.index);

        let rafId: number | null = null;
        let cancelled = false;

        const measureDelta = () =>
          target.getBoundingClientRect().top -
          container.getBoundingClientRect().top -
          HEADING_SCROLL_OFFSET_PX;

        const computeClampedScrollTop = (delta: number) => {
          const maxScrollTop = Math.max(
            0,
            container.scrollHeight - container.clientHeight,
          );
          return Math.min(maxScrollTop, Math.max(0, container.scrollTop + delta));
        };

        const finishJump = (keepGraceLock: boolean) => {
          if (cancelled) return;
          cancelled = true;
          if (rafId !== null) {
            window.cancelAnimationFrame(rafId);
            rafId = null;
          }
          cancelJumpRef.current = null;
          scrollLockUntilRef.current = keepGraceLock
            ? performance.now() + POST_JUMP_SCROLL_LOCK_MS
            : 0;
        };

        cancelJumpRef.current = () => {
          finishJump(false);
        };

        /** 针对屏外 content-visibility: auto 块展开引起的高度变化进行多帧精确收敛 */
        const startConvergence = () => {
          let frameCount = 0;
          let stableFrames = 0;
          let lastScrollHeight = container.scrollHeight;

          const step = () => {
            rafId = null;
            if (cancelled) return;
            if (!target.isConnected) {
              finishJump(false);
              return;
            }

            const delta = measureDelta();
            const clampedTarget = computeClampedScrollTop(delta);
            const heightStable =
              Math.abs(container.scrollHeight - lastScrollHeight) <= 1;
            const atTarget =
              Math.abs(delta) <= JUMP_POSITION_TOLERANCE_PX ||
              (Math.abs(container.scrollTop - clampedTarget) <= 1 &&
                heightStable);

            if (atTarget) {
              stableFrames += 1;
              if (stableFrames >= 2) {
                finishJump(true);
                return;
              }
            } else {
              stableFrames = 0;
              lastScrollHeight = container.scrollHeight;
              container.scrollTop = clampedTarget;
            }

            frameCount += 1;
            if (frameCount >= MAX_CONVERGENCE_FRAMES) {
              finishJump(true);
              return;
            }
            rafId = window.requestAnimationFrame(step);
          };

          rafId = window.requestAnimationFrame(step);
        };

        const initialDelta = measureDelta();
        const initialTargetTop = computeClampedScrollTop(initialDelta);

        // 长距离跳转直接瞬移并多帧收敛，避免平滑滚动扫过大量未展开代码块导致停在半路
        if (Math.abs(initialDelta) > container.clientHeight) {
          container.scrollTop = initialTargetTop;
          startConvergence();
          return;
        }

        // 短距离保留平滑滚动，结束后若因内容展开产生偏差再补做收敛校准
        const startTime = performance.now();
        let lastScrollTop = container.scrollTop;
        let idleFrames = 0;
        container.scrollTo({ top: initialTargetTop, behavior: 'smooth' });

        const waitSmoothSettle = () => {
          rafId = null;
          if (cancelled) return;
          if (!target.isConnected) {
            finishJump(false);
            return;
          }

          if (Math.abs(container.scrollTop - lastScrollTop) <= 0.5) {
            idleFrames += 1;
          } else {
            idleFrames = 0;
            lastScrollTop = container.scrollTop;
          }

          if (
            idleFrames >= 2 ||
            performance.now() - startTime >= SMOOTH_SCROLL_MAX_SETTLE_MS
          ) {
            const remainingDelta = measureDelta();
            const clampedRemaining = computeClampedScrollTop(remainingDelta);
            if (
              Math.abs(remainingDelta) > JUMP_POSITION_TOLERANCE_PX &&
              Math.abs(container.scrollTop - clampedRemaining) > 1
            ) {
              container.scrollTop = clampedRemaining;
              startConvergence();
              return;
            }
            finishJump(true);
            return;
          }

          rafId = window.requestAnimationFrame(waitSmoothSettle);
        };

        rafId = window.requestAnimationFrame(waitSmoothSettle);
      },
    }),
    [notifyActiveHeading],
  );

  // 独立监听用户交互以释放跳转锁，并在文档切换或卸载时取消未完成的跳转动画
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const releaseScrollLock = () => {
      cancelJumpRef.current?.();
      scrollLockUntilRef.current = 0;
    };

    container.addEventListener('wheel', releaseScrollLock, { passive: true });
    container.addEventListener('touchstart', releaseScrollLock, {
      passive: true,
    });
    container.addEventListener('pointerdown', releaseScrollLock, {
      passive: true,
    });

    return () => {
      cancelJumpRef.current?.();
      container.removeEventListener('wheel', releaseScrollLock);
      container.removeEventListener('touchstart', releaseScrollLock);
      container.removeEventListener('pointerdown', releaseScrollLock);
    };
  }, [editorKey]);

  // 仅在大纲可见时挂接 Scroll-Spy；cleanup 不得取消跳转，防止移动端点击标题关抽屉打断收敛
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    if (headingsCount === 0) {
      lastActiveIndexRef.current = null;
      notifyActiveHeading(null);
      return;
    }
    if (!isActive || !outlineVisible) {
      return;
    }

    lastActiveIndexRef.current = null;
    let rafId: number | null = null;

    const syncActiveHeading = () => {
      rafId = null;
      if (performance.now() < scrollLockUntilRef.current) return;
      const headingEls = getEditorHeadingElements(container);
      if (headingEls.length === 0) {
        notifyActiveHeading(null);
        return;
      }
      const thresholdTop =
        container.getBoundingClientRect().top + HEADING_SPY_THRESHOLD_PX;
      let activeIdx = 0;
      for (let idx = 0; idx < headingEls.length; idx += 1) {
        if (headingEls[idx].getBoundingClientRect().top <= thresholdTop) {
          activeIdx = idx;
        } else {
          break;
        }
      }
      notifyActiveHeading(activeIdx);
    };

    const scheduleSync = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(syncActiveHeading);
    };

    container.addEventListener('scroll', scheduleSync, { passive: true });
    // 等待 Milkdown 完成本帧渲染后再执行初始章节高亮同步
    scheduleSync();

    return () => {
      container.removeEventListener('scroll', scheduleSync);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [editorKey, headingsCount, isActive, outlineVisible, notifyActiveHeading]);

  // 切换标签或重新挂载后基于顶级块锚点恢复阅读位置（抵御 content-visibility 估算高度漂移）
  const initialScrollTopRef = useRef(initialScrollTop);
  initialScrollTopRef.current = initialScrollTop;
  const initialScrollSnapshotRef = useRef(initialScrollSnapshot);
  initialScrollSnapshotRef.current = initialScrollSnapshot;

  useLayoutEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const canvasEl = container.querySelector<HTMLElement>('.nb-editor-canvas');
    const revealCanvas = () => {
      if (canvasEl) {
        canvasEl.style.opacity = '';
      }
    };

    const snapshot: EditorScrollSnapshot = initialScrollSnapshotRef.current ?? {
      scrollTop: initialScrollTopRef.current,
    };
    const hasBlockAnchor = snapshot.blockIndex !== undefined;
    if (snapshot.scrollTop <= 0 && !hasBlockAnchor) {
      pendingRestoreSnapshotRef.current = null;
      revealCanvas();
      container.scrollTop = 0;
      return;
    }

    // 首帧绘制前临时隐藏内容层（不影响布局与 content-visibility 测量），避免先闪顶部再跳位置
    if (canvasEl) {
      canvasEl.style.opacity = '0';
    }

    let finished = false;
    let rafId: number | null = null;
    let settleTimer: number | null = null;
    let revealTimer: number | null = null;
    let maxTimer: number | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let mutationObserver: MutationObserver | null = null;

    pendingRestoreSnapshotRef.current = snapshot;
    scrollLockUntilRef.current = Number.POSITIVE_INFINITY;

    const cleanup = (releaseScrollSpy: boolean) => {
      if (finished) return;
      finished = true;
      pendingRestoreSnapshotRef.current = null;
      revealCanvas();
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (settleTimer !== null) {
        window.clearTimeout(settleTimer);
        settleTimer = null;
      }
      if (revealTimer !== null) {
        window.clearTimeout(revealTimer);
        revealTimer = null;
      }
      if (maxTimer !== null) {
        window.clearTimeout(maxTimer);
        maxTimer = null;
      }
      resizeObserver?.disconnect();
      resizeObserver = null;
      mutationObserver?.disconnect();
      mutationObserver = null;
      container.removeEventListener('wheel', handleUserInterrupt);
      container.removeEventListener('touchstart', handleUserInterrupt);
      container.removeEventListener('pointerdown', handleUserInterrupt);
      container.removeEventListener('keydown', handleUserInterrupt);
      scrollLockUntilRef.current = 0;
      if (releaseScrollSpy) {
        container.dispatchEvent(new Event('scroll'));
      }
    };

    const handleUserInterrupt = () => {
      cleanup(true);
    };

    const computeClamped = (nextTop: number) => {
      const maxTop = Math.max(0, container.scrollHeight - container.clientHeight);
      return Math.min(maxTop, Math.max(0, nextTop));
    };

    const scheduleApply = () => {
      if (finished || rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        applyScroll(false);
      });
    };

    const applyScroll = (isFallback: boolean) => {
      if (finished) return;
      const proseEl = container.querySelector('.ProseMirror');
      if (!proseEl) return;

      const maxTop = Math.max(0, container.scrollHeight - container.clientHeight);
      if (maxTop <= 0) return;

      let delta = 0;
      let usedAnchor = false;
      if (snapshot.blockIndex !== undefined) {
        const count = proseEl.children.length;
        if (count <= snapshot.blockIndex && !isFallback) {
          // 文档尚未完成全部块节点渲染，等待 MutationObserver / ResizeObserver
          return;
        }
        const safeIdx = Math.min(snapshot.blockIndex, Math.max(0, count - 1));
        const targetBlock = proseEl.children[safeIdx];
        if (targetBlock) {
          const elTop = targetBlock.getBoundingClientRect().top;
          const containerTop = container.getBoundingClientRect().top;
          delta = elTop - containerTop + (snapshot.blockOffset ?? 0);
          usedAnchor = true;
        }
      }

      if (!usedAnchor) {
        const clamped = computeClamped(snapshot.scrollTop);
        delta = clamped - container.scrollTop;
      }

      const clampedTarget = computeClamped(container.scrollTop + delta);
      const needsMove = Math.abs(clampedTarget - container.scrollTop) > 1;
      if (needsMove) {
        container.scrollTop = clampedTarget;
      }

      const atAnchor =
        Math.abs(delta) <= JUMP_POSITION_TOLERANCE_PX ||
        (!needsMove && Math.abs(container.scrollTop - clampedTarget) <= 1);

      if (!atAnchor && !isFallback) {
        if (settleTimer !== null) {
          window.clearTimeout(settleTimer);
          settleTimer = null;
        }
        // 滚动后可能触发附近 content-visibility 块展开，继续多帧收敛
        scheduleApply();
        return;
      }

      // 首次精准对齐锚点后立即显形，后台继续保留短稳定期应对图片加载微调
      revealCanvas();
      if (revealTimer !== null) {
        window.clearTimeout(revealTimer);
        revealTimer = null;
      }

      if (settleTimer === null && !isFallback) {
        settleTimer = window.setTimeout(() => {
          settleTimer = null;
          cleanup(true);
        }, 200);
      }
    };

    container.addEventListener('wheel', handleUserInterrupt, { passive: true });
    container.addEventListener('touchstart', handleUserInterrupt, { passive: true });
    container.addEventListener('pointerdown', handleUserInterrupt, { passive: true });
    container.addEventListener('keydown', handleUserInterrupt, { passive: true });

    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        scheduleApply();
      });
      resizeObserver.observe(container);
      if (canvasEl) {
        resizeObserver.observe(canvasEl);
      }
    }

    if (typeof MutationObserver !== 'undefined' && canvasEl) {
      mutationObserver = new MutationObserver(() => {
        scheduleApply();
      });
      mutationObserver.observe(canvasEl, { childList: true, subtree: true });
    }

    // 显形兜底 600ms，避免任何极端情况停留在不可见状态
    revealTimer = window.setTimeout(() => {
      revealTimer = null;
      revealCanvas();
    }, 600);

    // 兜底上限 1800ms：防止短文档或极端异步加载导致恢复监听长期挂起
    maxTimer = window.setTimeout(() => {
      maxTimer = null;
      applyScroll(true);
      cleanup(true);
    }, 1800);

    scheduleApply();

    return () => {
      cleanup(false);
    };
  }, [editorKey]);

  /** 仅在挂载/切文档键变化时计算初始预览文本，确保切换主题/语言不重装编辑器 */
  const initialPreview = useMemo(
    () => toPreviewMarkdown(portableMarkdown, docDir),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [editorKey],
  );
  const lastPreviewRef = useRef(initialPreview);
  if (lastPreviewRef.current !== initialPreview && editorKey) {
    lastPreviewRef.current = initialPreview;
  }

  const handleChange = useCallback(
    (nextPreview: string) => {
      if (nextPreview === lastPreviewRef.current) return;
      lastPreviewRef.current = nextPreview;
      const nextPortable = toPortableMarkdown(nextPreview, docDirRef.current);
      onChangePortable(nextPortable);
    },
    [onChangePortable],
  );

  const imageUpload = useMemo(
    () => ({
      maxFileSize: MAX_IMAGE_SIZE_BYTES,
      allowedProtocols: ['nibdown-file:'],
      upload: async (file: File) => {
        const currentDocPath = docPathRef.current;
        const messages = i18nRef.current;
        if (!currentDocPath) {
          onErrorRef.current(messages.saveBeforeImageError);
          throw new Error(messages.saveBeforeImageError);
        }
        if (file.size > MAX_IMAGE_SIZE_BYTES) {
          onErrorRef.current(messages.imageTooLargeError);
          throw new Error(messages.imageTooLargeError);
        }
        const isImageMime = file.type.startsWith('image/');
        const hasValidExt = ALLOWED_IMAGE_EXT.test(file.name);
        if (!isImageMime && !hasValidExt) {
          onErrorRef.current(messages.unsupportedImageError);
          throw new Error(messages.unsupportedImageError);
        }

        const bytes = new Uint8Array(await file.arrayBuffer());
        const saved = await tauriStorageAdapter.saveLocalImage(
          currentDocPath,
          file.name || 'clipboard.png',
          bytes,
        );
        return buildDefaultPreviewUri(saved.absolutePath);
      },
    }),
    [],
  );

  /** 点击正文左右留白区域时，将横向坐标夹紧到编辑区边缘并委托 Milkdown 聚焦对应行 */
  const handleCanvasMouseDown = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (readOnly || !event.nativeEvent.isTrusted || event.button !== 0) return;

    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest(EDITOR_INTERACTIVE_SELECTOR)) return;

    const container = event.currentTarget;
    const containerRect = container.getBoundingClientRect();
    // 排除点击在滚动条轨道或滑块上的情况
    if (
      (container.clientWidth > 0 &&
        event.clientX >=
          containerRect.left + container.clientLeft + container.clientWidth) ||
      (container.clientHeight > 0 &&
        event.clientY >=
          containerRect.top + container.clientTop + container.clientHeight)
    ) {
      return;
    }

    const editorEl = container.querySelector('.zt-md-editor');
    const proseEl = editorEl?.querySelector('.ProseMirror');
    if (!editorEl || !proseEl) return;

    const proseRect = proseEl.getBoundingClientRect();
    if (proseRect.width <= 0) return;

    const isLeftMargin = event.clientX < proseRect.left;
    const isRightMargin = event.clientX > proseRect.right;
    if (!isLeftMargin && !isRightMargin) return;

    const minX = Math.ceil(proseRect.left) + 1;
    const maxX = Math.floor(proseRect.right) - 1;
    let clampedX =
      minX <= maxX
        ? isLeftMargin
          ? minX
          : maxX
        : Math.round((proseRect.left + proseRect.right) / 2);
    const clampedY = Math.max(event.clientY, proseRect.top + 1);

    // 命中代码块时向内收敛到 <code> 可见区域，避开 <pre> 边框与左右内边距
    const hitEl = document.elementFromPoint(clampedX, clampedY);
    const codeEl = hitEl
      ?.closest('.zt-md-code-block')
      ?.querySelector('pre > code');
    if (codeEl) {
      const codeRect = codeEl.getBoundingClientRect();
      if (codeRect.width > 0) {
        const codeMinX = Math.max(minX, Math.ceil(codeRect.left) + 1);
        const codeMaxX = Math.min(maxX, Math.floor(codeRect.right) - 1);
        if (codeMinX <= codeMaxX) {
          clampedX = isLeftMargin ? codeMinX : codeMaxX;
        }
      }
    }

    event.preventDefault();
    // 长文档处于 IME 隔离态时，先触发 ProseMirror 自身 pointerdown 退出隔离，避免焦点卡在原块
    if (proseEl.classList.contains('zt-md-ime-isolating')) {
      proseEl.dispatchEvent(
        new PointerEvent('pointerdown', {
          bubbles: false,
          cancelable: true,
          isPrimary: true,
          button: 0,
        }),
      );
    }
    editorEl.dispatchEvent(
      new MouseEvent('mousedown', {
        bubbles: true,
        cancelable: true,
        view: window,
        button: 0,
        buttons: 1,
        clientX: clampedX,
        clientY: clampedY,
      }),
    );
  };

  return (
    <div
      ref={scrollContainerRef}
      className={cn(
        'flex min-h-0 flex-1 flex-col overflow-y-auto',
        isMobile ? 'px-3.5 pt-3' : 'px-3.5 pt-3 md:px-8 md:pt-6',
      )}
      onMouseDown={handleCanvasMouseDown}
      onInputCapture={() => {
        if (!readOnly) onRecentInput?.();
      }}
    >
      <div
        className={cn(
          'nb-editor-canvas mx-auto flex w-full flex-[1_0_auto] flex-col',
          isMobile ? 'max-w-full' : 'max-w-[var(--nb-editor-max-width,820px)]',
        )}
      >
        <MilkdownEditor
          key={editorKey}
          defaultValue={initialPreview}
          onChange={handleChange}
          theme={theme}
          locale={locale}
          readOnly={readOnly}
          debounceMs={80}
          shortcutMode="modShift"
          placeholder={i18n.editorPlaceholder}
          imageUpload={imageUpload}
        />
      </div>
    </div>
  );
});

export const MarkdownEditorPane = memo(MarkdownEditorPaneBase);
MarkdownEditorPane.displayName = 'MarkdownEditorPane';
