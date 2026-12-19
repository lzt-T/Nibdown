import { useCallback, useMemo, useRef } from 'react';
import { MilkdownEditor } from 'zt-react-milkdown';
import 'zt-react-milkdown/style.css';
import { useI18n } from '@/i18n/useI18n';
import {
  buildDefaultPreviewUri,
  toPortableMarkdown,
  toPreviewMarkdown,
} from '@/services/markdown/imagePathMapper';
import { tauriStorageAdapter } from '@/services/storage/tauriStorageAdapter';
import type { AppLocale, ResolvedTheme } from '@/types/preferences';

const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024;
const ALLOWED_IMAGE_EXT = /\.(png|jpe?g|gif|webp|svg|avif|bmp)$/i;

interface MarkdownEditorPaneProps {
  editorKey: string;
  docPath: string | null;
  docDir: string;
  portableMarkdown: string;
  readOnly: boolean;
  theme: ResolvedTheme;
  locale: AppLocale;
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

  return (
    <div className="nb-editor-canvas mx-auto min-h-full max-w-[820px]">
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
  );
}
