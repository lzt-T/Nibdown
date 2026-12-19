import {
  type MouseEvent as ReactMouseEvent,
  useCallback,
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
import { tauriStorageAdapter } from '@/services/storage/tauriStorageAdapter';
import type { AppLocale, ResolvedTheme } from '@/types/preferences';

const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024;
const ALLOWED_IMAGE_EXT = /\.(png|jpe?g|gif|webp|svg|avif|bmp)$/i;
/** 编辑器内部已有独立交互行为的区域，两侧留白点击代理需跳过这些目标 */
const EDITOR_INTERACTIVE_SELECTOR =
  '.ProseMirror, .zt-md-content-portal, .zt-md-portal, .zt-md-search-panel, .zt-md-header, .zt-md-error';

interface MarkdownEditorPaneProps {
  editorKey: string;
  docPath: string | null;
  docDir: string;
  portableMarkdown: string;
  readOnly: boolean;
  theme: ResolvedTheme;
  locale: AppLocale;
  isMobile: boolean;
  onChangePortable: (nextPortableMarkdown: string) => void;
  onErrorNotice: (message: string) => void;
}

/** 集成 `zt-react-milkdown` 的所见即所得编辑面板 */
export function MarkdownEditorPane({
  editorKey,
  docPath,
  docDir,
  portableMarkdown,
  readOnly,
  theme,
  locale,
  isMobile,
  onChangePortable,
  onErrorNotice,
}: MarkdownEditorPaneProps) {
  const i18n = useI18n();
  const docPathRef = useRef(docPath);
  docPathRef.current = docPath;
  const docDirRef = useRef(docDir);
  docDirRef.current = docDir;
  const onErrorRef = useRef(onErrorNotice);
  onErrorRef.current = onErrorNotice;
  const i18nRef = useRef(i18n);
  i18nRef.current = i18n;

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
}
