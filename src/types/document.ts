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

/** 本地图片落盘返回值 */
export interface SavedImageAsset {
  relativePath: string;
  absolutePath: string;
  fileName: string;
}
