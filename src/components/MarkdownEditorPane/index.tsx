import {
  forwardRef,
  type MouseEvent as ReactMouseEvent,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import { MilkdownEditor } from 'zt-react-milkdown';
import 'zt-react-milkdown/style.css';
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
  onChangePortable: (nextPortableMarkdown: string) => void;
  onErrorNotice: (message: string) => void;
  onActiveHeadingChange?: (index: number | null) => void;
}

/** 集成 `zt-react-milkdown` 的所见即所得编辑面板 */
export const MarkdownEditorPane = forwardRef<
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
    onChangePortable,
    onErrorNotice,
    onActiveHeadingChange,
  },
  ref,
) {
  const i18n = useI18n();
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const scrollLockUntilRef = useRef(0);
  const cancelJumpRef = useRef<(() => void) | null>(null);
  const lastActiveIndexRef = useRef<number | null>(null);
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
    if (lastActiveIndexRef.current === nextIndex) return;
    lastActiveIndexRef.current = nextIndex;
    onActiveHeadingChangeRef.current?.(nextIndex);
  }, []);

  useImperativeHandle(
    ref,
    () => ({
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

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    lastActiveIndexRef.current = null;
    if (headingsCount === 0) {
      notifyActiveHeading(null);
      return;
    }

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

    const releaseScrollLock = () => {
      cancelJumpRef.current?.();
      scrollLockUntilRef.current = 0;
    };

    container.addEventListener('scroll', scheduleSync, { passive: true });
    container.addEventListener('wheel', releaseScrollLock, { passive: true });
    container.addEventListener('touchstart', releaseScrollLock, {
      passive: true,
    });
    container.addEventListener('pointerdown', releaseScrollLock, {
      passive: true,
    });
    // 等待 Milkdown 完成本帧渲染后再执行初始章节高亮同步
    scheduleSync();

    return () => {
      cancelJumpRef.current?.();
      container.removeEventListener('scroll', scheduleSync);
      container.removeEventListener('wheel', releaseScrollLock);
      container.removeEventListener('touchstart', releaseScrollLock);
      container.removeEventListener('pointerdown', releaseScrollLock);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [editorKey, headingsCount, notifyActiveHeading]);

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
        isMobile ? 'px-3.5 pt-3' : 'px-8 pt-6',
      )}
      onMouseDown={handleCanvasMouseDown}
    >
      <div className="nb-editor-canvas mx-auto flex w-full max-w-[820px] flex-[1_0_auto] flex-col">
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
