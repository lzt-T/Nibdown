import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { openUrl } from '@tauri-apps/plugin-opener';

/** 官方 GitHub Releases 兜底页面 */
export const GITHUB_RELEASES_URL = 'https://github.com/lzt-T/Nibdown/releases';

/** 后端推送更新下载进度的事件名 */
export const UPDATE_PROGRESS_EVENT = 'nibdown://updater-progress';

/** 更新检查返回值 */
export interface UpdateCheckResult {
  currentVersion: string;
  available: boolean;
  version: string | null;
  notes: string | null;
  pubDate: string | null;
  releaseUrl: string;
  canAutoInstall: boolean;
  sizeBytes: number | null;
  versionCode: number | null;
  platform: 'windows' | 'macos' | 'linux' | 'android' | 'ios';
}

/** 更新下载进度载荷 */
export interface UpdateProgressPayload {
  downloadedBytes: number;
  totalBytes: number | null;
  percent: number | null;
}

/** 后端结构化错误对象 */
export interface UpdaterCommandError {
  code?: string;
  message?: string;
}

/** 判断当前是否运行在 Tauri 原生宿主环境中（避免浏览器预览误调用 IPC） */
export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

/** 解析 Tauri 命令抛出的结构化错误 */
export function parseUpdaterError(error: unknown): {
  code: string;
  message: string;
} {
  if (error && typeof error === 'object') {
    const candidate = error as UpdaterCommandError;
    if (typeof candidate.code === 'string' || typeof candidate.message === 'string') {
      return {
        code: candidate.code || 'UPDATER_ERROR',
        message: candidate.message || 'Update operation failed',
      };
    }
  }
  if (error instanceof Error) {
    return { code: 'UPDATER_ERROR', message: error.message };
  }
  return { code: 'UPDATER_ERROR', message: String(error || 'Unknown error') };
}

/** 跨平台更新原生能力调用服务 */
export const updaterService = {
  /** 读取当前应用版本号 */
  async getAppVersion(): Promise<string> {
    if (!isTauriRuntime()) return '0.0.0-web';
    return invoke<string>('get_app_version');
  },

  /** 检查官方 GitHub Releases 正式版更新 */
  async checkForUpdate(): Promise<UpdateCheckResult> {
    if (!isTauriRuntime()) {
      throw { code: 'UPDATE_NOT_SUPPORTED', message: 'Not running in Tauri runtime' };
    }
    return invoke<UpdateCheckResult>('check_for_update');
  },

  /** 下载并校验当前平台待安装更新包 */
  async downloadUpdate(): Promise<void> {
    await invoke<void>('download_update');
  },

  /** 取消正在进行的更新包下载 */
  async cancelDownload(): Promise<void> {
    await invoke<void>('cancel_update_download');
  },

  /** 桌面端应用已验签更新包并重启 */
  async installAndRestart(): Promise<void> {
    await invoke<void>('install_and_restart');
  },

  /** 检查 Android 是否已授予安装未知来源应用权限 */
  async canInstallApk(): Promise<boolean> {
    return invoke<boolean>('can_install_apk');
  },

  /** 打开 Android 系统「安装未知应用」权限设置页 */
  async openInstallPermissionSettings(): Promise<void> {
    await invoke<void>('open_install_permission_settings');
  },

  /** 调起 Android 系统安装器安装已完成 SHA-256 校验的 APK */
  async installDownloadedApk(): Promise<void> {
    await invoke<void>('install_downloaded_apk');
  },

  /** 订阅更新下载进度事件 */
  async onProgress(
    handler: (payload: UpdateProgressPayload) => void,
  ): Promise<UnlistenFn> {
    if (!isTauriRuntime()) {
      return () => {};
    }
    return listen<UpdateProgressPayload>(UPDATE_PROGRESS_EVENT, (event) => {
      handler(event.payload);
    });
  },

  /** 使用受限于 GitHub Releases 域名作用域的外链打开器跳转发布页 */
  async openReleasesPage(url: string = GITHUB_RELEASES_URL): Promise<void> {
    const target = url.startsWith(GITHUB_RELEASES_URL)
      ? url
      : GITHUB_RELEASES_URL;
    if (isTauriRuntime()) {
      await openUrl(target);
      return;
    }
    window.open(target, '_blank', 'noopener,noreferrer');
  },
};
