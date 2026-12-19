import { useCallback, useEffect, useRef } from 'react';
import { normalizeDocPathKey, useDocumentStore } from '@/stores/documentStore';
import type { DocumentPayload } from '@/types/document';

/** Android 原生插件热启动收到新外部文件后向 WebView 派发的事件名 */
export const ANDROID_EXTERNAL_FILE_EVENT = 'nibdown-external-file-received';

/** 移动端外部文件消费 Hook 入参 */
export interface UseMobileExternalOpenOptions {
  /** 是否处于移动端运行环境 */
  isMobile: boolean;
  /** 获取当前是否已完成启动引导 */
  isBootstrapped: () => boolean;
  /** 获取当前移动端工作区根目录 */
  getWorkspaceRoot: () => string | null;
  /** 从后端消费一次待处理的外部文件导入载荷 */
  consumePendingExternalOpen: () => Promise<DocumentPayload | null>;
  /** 刷新工作区文件树 */
  refreshTree: (rootPath: string) => Promise<void>;
  /** 切走当前激活标签前的清理与静默保存动作 */
  prepareDepartingTab: () => Promise<void>;
  /** 激活已存在的标签页 */
  switchToTab: (tabId: string) => Promise<void>;
  /** 打开新导入文档为永久标签页 */
  openDocument: (payload: DocumentPayload) => string;
  /** 记录最近打开文件 */
  recordRecentFile: (filePath: string) => void;
  /** 格式化后端错误文案 */
  formatStorageError: (err: unknown) => string;
  /** 展示通知提示 */
  showNotice: (text: string, isError?: boolean) => void;
}

/** 管理移动端外部打开/分享文件的冷启动与热启动幂等消费流程 */
export function useMobileExternalOpen(options: UseMobileExternalOpenOptions) {
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const inFlightRef = useRef(false);
  const queuedRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  /** 串行消费待处理的外部文件；并发触发时排队补跑一次防止热启动事件丢失 */
  const consumeExternalFile = useCallback(async () => {
    if (inFlightRef.current) {
      queuedRef.current = true;
      return;
    }

    inFlightRef.current = true;
    try {
      do {
        queuedRef.current = false;
        const latest = optionsRef.current;
        try {
          const payload = await latest.consumePendingExternalOpen();
          if (!payload || !mountedRef.current) {
            continue;
          }

          const rootPath = latest.getWorkspaceRoot();
          if (rootPath) {
            await latest.refreshTree(rootPath);
          }

          const targetKey = normalizeDocPathKey(payload.path);
          const existing = useDocumentStore
            .getState()
            .tabs.find(
              (tab) => tab.path !== null && normalizeDocPathKey(tab.path) === targetKey,
            );

          if (existing) {
            await latest.switchToTab(existing.id);
          } else {
            await latest.prepareDepartingTab();
            latest.openDocument(payload);
            latest.recordRecentFile(payload.path);
          }
        } catch (err) {
          if (mountedRef.current) {
            latest.showNotice(latest.formatStorageError(err), true);
          }
        }
      } while (queuedRef.current && mountedRef.current);
    } finally {
      inFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (!options.isMobile) return;

    const handleExternalEvent = () => {
      if (!optionsRef.current.isBootstrapped()) return;
      void consumeExternalFile();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      if (!optionsRef.current.isBootstrapped()) return;
      void consumeExternalFile();
    };

    window.addEventListener(ANDROID_EXTERNAL_FILE_EVENT, handleExternalEvent);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener(ANDROID_EXTERNAL_FILE_EVENT, handleExternalEvent);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [consumeExternalFile, options.isMobile]);

  return { consumeExternalFile };
}
