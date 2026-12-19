/** 从后端读取或落盘后的文档信息 */
export interface DocumentPayload {
  path: string;
  name: string;
  parentDir: string;
  content: string;
  readOnly: boolean;
}

/** 当前编辑器模式 */
export type EditorMode = 'wysiwyg' | 'source';

/** 文档保存状态 */
export type DocumentSaveStatus = 'idle' | 'saving' | 'saved' | 'error';

/** 编辑区滚动锚点快照（结合块索引/行号与偏移量，抵御 content-visibility 估算高度漂移） */
export interface EditorScrollSnapshot {
  scrollTop: number;
  /** WYSIWYG 模式下视口顶部命中的 .ProseMirror 直接子块索引 */
  blockIndex?: number;
  /** 视口顶部相对于锚点块/行顶部的像素偏移 */
  blockOffset?: number;
  /** 源码模式下视口顶部对应的 1-based 行号 */
  topLine?: number;
}

/** 单个已打开文档标签页的完整会话状态 */
export interface DocumentTab {
  /** 独立于文件路径的稳定标签 ID，重命名或另存为后保持不变 */
  id: string;
  path: string | null;
  name: string;
  parentDir: string;
  readOnly: boolean;
  editorMode: EditorMode;
  savedMarkdown: string;
  currentMarkdown: string;
  isDirty: boolean;
  saveStatus: DocumentSaveStatus;
  saveError: string | null;
  scrollTopWysiwyg: number;
  scrollTopSource: number;
  scrollAnchorWysiwyg: EditorScrollSnapshot | null;
  scrollAnchorSource: EditorScrollSnapshot | null;
  activeHeadingIndex: number | null;
  /** 懒加载恢复的占位标签在首次激活完成磁盘读取前为 false */
  loaded: boolean;
  /** 内容重载或水合时递增，用于安全重建编辑器实例 */
  sessionKey: number;
  /** 进入源码模式时的正文快照，用于返回 WYSIWYG 时判断是否需要重装编辑器 */
  sourceEntrySnapshot: string;
  /** 从源码模式带着改动返回 WYSIWYG 时递增 */
  sourceReturnKey: number;
}

/** 未保存确认弹窗展示的脏文档摘要项 */
export interface DirtyTabSummary {
  id: string;
  name: string;
}

/** 本地图片落盘返回值 */
export interface SavedImageAsset {
  relativePath: string;
  absolutePath: string;
  fileName: string;
}
