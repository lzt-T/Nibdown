import { create } from 'zustand';
import {
  GITHUB_RELEASES_URL,
  parseUpdaterError,
  updaterService,
  type UpdateCheckResult,
  type UpdateProgressPayload,
} from '@/services/updater/updaterService';
import { usePreferencesStore } from '@/stores/preferencesStore';

/** 启动后延迟静默检查更新的毫秒数（避开首屏渲染与工作区加载峰值） */
export const STARTUP_UPDATE_CHECK_DELAY_MS = 2500;

/** 更新状态机阶段 */
export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'upToDate'
  | 'available'
  | 'downloading'
  | 'ready'
  | 'permissionRequired'
  | 'error';

interface CheckOptions {
  /** 静默检查模式下离线/错误不弹窗，且忽略用户已跳过的版本 */
  silent?: boolean;
}

interface UpdaterState {
  currentVersion: string | null;
  status: UpdateStatus;
  updateInfo: UpdateCheckResult | null;
  progress: UpdateProgressPayload | null;
  errorCode: string | null;
  errorMessage: string | null;
  dialogOpen: boolean;
  hasUnreadUpdate: boolean;
  loadCurrentVersion: () => Promise<void>;
  setDialogOpen: (open: boolean) => void;
  setProgress: (progress: UpdateProgressPayload) => void;
  checkForUpdate: (options?: CheckOptions) => Promise<UpdateCheckResult | null>;
  startDownload: () => Promise<void>;
  cancelDownload: () => Promise<void>;
  skipCurrentVersion: () => void;
  openPermissionSettings: () => Promise<void>;
  openReleasesFallback: () => Promise<void>;
  requestInstall: (
    runWithGuard: (action: () => Promise<void> | void) => void,
  ) => Promise<void>;
  reset: () => void;
}

/** 全局应用更新状态机 Store（供 TopBar、UpdateDialog 与启动检查共享） */
export const useUpdaterStore = create<UpdaterState>((set, get) => ({
  currentVersion: null,
  status: 'idle',
  updateInfo: null,
  progress: null,
  errorCode: null,
  errorMessage: null,
  dialogOpen: false,
  hasUnreadUpdate: false,

  async loadCurrentVersion() {
    try {
      const version = await updaterService.getAppVersion();
      set({ currentVersion: version });
    } catch {
      // 非原生宿主或读取失败时保持为空
    }
  },

  setDialogOpen(dialogOpen) {
    set({ dialogOpen });
    if (dialogOpen) {
      set({ hasUnreadUpdate: false });
    }
  },

  setProgress(progress) {
    if (get().status === 'downloading') {
      set({ progress });
    }
  },

  async checkForUpdate(options) {
    const silent = options?.silent === true;
    const currentStatus = get().status;
    if (currentStatus === 'checking' || currentStatus === 'downloading') {
      return null;
    }

    set({
      status: 'checking',
      errorCode: null,
      errorMessage: null,
      progress: null,
      ...(silent ? {} : { dialogOpen: true, hasUnreadUpdate: false }),
    });

    try {
      const result = await updaterService.checkForUpdate();
      set({ currentVersion: result.currentVersion });

      if (!result.available || !result.version) {
        set({
          status: silent ? 'idle' : 'upToDate',
          updateInfo: null,
          hasUnreadUpdate: false,
        });
        return result;
      }

      const skippedVersion = usePreferencesStore.getState().skippedUpdateVersion;
      if (silent && skippedVersion === result.version) {
        set({
          status: 'idle',
          updateInfo: result,
          hasUnreadUpdate: false,
        });
        return result;
      }

      set({
        status: 'available',
        updateInfo: result,
        hasUnreadUpdate: silent,
      });
      return result;
    } catch (error) {
      if (silent) {
        // 后台静默检查遇到离线、超时或未配置公钥时保持零打扰
        set({ status: 'idle', errorCode: null, errorMessage: null });
        return null;
      }
      const parsed = parseUpdaterError(error);
      set({
        status: 'error',
        errorCode: parsed.code,
        errorMessage: parsed.message,
      });
      return null;
    }
  },

  async startDownload() {
    const info = get().updateInfo;
    if (!info?.available || !info.canAutoInstall) {
      return;
    }
    set({
      status: 'downloading',
      progress: {
        downloadedBytes: 0,
        totalBytes: info.sizeBytes ?? null,
        percent: 0,
      },
      errorCode: null,
      errorMessage: null,
    });

    try {
      await updaterService.downloadUpdate();
      // 若下载期间用户已取消，不覆盖回 ready 状态
      if (get().status !== 'downloading') {
        return;
      }
      set({
        status: 'ready',
        progress: {
          downloadedBytes: get().progress?.totalBytes ?? info.sizeBytes ?? 0,
          totalBytes: get().progress?.totalBytes ?? info.sizeBytes ?? null,
          percent: 100,
        },
      });
    } catch (error) {
      const parsed = parseUpdaterError(error);
      if (parsed.code === 'UPDATE_CANCELLED') {
        set({ status: 'available', progress: null, errorCode: null, errorMessage: null });
        return;
      }
      set({
        status: 'error',
        progress: null,
        errorCode: parsed.code,
        errorMessage: parsed.message,
      });
    }
  },

  async cancelDownload() {
    if (get().status !== 'downloading') return;
    // 立即回到 available 状态并异步通知后端中止流
    set({ status: 'available', progress: null, errorCode: null, errorMessage: null });
    try {
      await updaterService.cancelDownload();
    } catch {
      // 忽略取消指令返回时下载已结束的竞态错误
    }
  },

  skipCurrentVersion() {
    const version = get().updateInfo?.version;
    if (!version) return;
    usePreferencesStore.getState().setSkippedUpdateVersion(version);
    set({
      dialogOpen: false,
      hasUnreadUpdate: false,
      status: 'idle',
      progress: null,
    });
  },

  async openPermissionSettings() {
    try {
      await updaterService.openInstallPermissionSettings();
    } catch (error) {
      const parsed = parseUpdaterError(error);
      set({
        status: 'error',
        errorCode: parsed.code,
        errorMessage: parsed.message,
      });
    }
  },

  async openReleasesFallback() {
    const url = get().updateInfo?.releaseUrl || GITHUB_RELEASES_URL;
    try {
      await updaterService.openReleasesPage(url);
    } catch (error) {
      const parsed = parseUpdaterError(error);
      set({
        status: 'error',
        errorCode: parsed.code,
        errorMessage: parsed.message,
      });
    }
  },

  async requestInstall(runWithGuard) {
    const info = get().updateInfo;
    if (!info) return;

    if (info.platform === 'android') {
      try {
        const granted = await updaterService.canInstallApk();
        if (!granted) {
          set({ status: 'permissionRequired' });
          return;
        }
        // 已授权则保留 ready 状态，并通过未保存护航调起系统安装器
        set({ status: 'ready' });
        runWithGuard(async () => {
          try {
            await updaterService.installDownloadedApk();
          } catch (error) {
            const parsed = parseUpdaterError(error);
            set({
              status: 'error',
              errorCode: parsed.code,
              errorMessage: parsed.message,
            });
          }
        });
      } catch (error) {
        const parsed = parseUpdaterError(error);
        set({
          status: 'error',
          errorCode: parsed.code,
          errorMessage: parsed.message,
        });
      }
      return;
    }

    runWithGuard(async () => {
      try {
        await updaterService.installAndRestart();
      } catch (error) {
        const parsed = parseUpdaterError(error);
        set({
          status: 'error',
          errorCode: parsed.code,
          errorMessage: parsed.message,
        });
      }
    });
  },

  reset() {
    set({
      currentVersion: null,
      status: 'idle',
      updateInfo: null,
      progress: null,
      errorCode: null,
      errorMessage: null,
      dialogOpen: false,
      hasUnreadUpdate: false,
    });
  },
}));
