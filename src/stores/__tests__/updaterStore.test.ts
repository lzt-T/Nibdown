import { beforeEach, describe, expect, it, vi } from 'vitest';
import { updaterService, type UpdateCheckResult } from '@/services/updater/updaterService';
import { usePreferencesStore } from '@/stores/preferencesStore';
import { useUpdaterStore } from '@/stores/updaterStore';

const desktopUpdateFixture: UpdateCheckResult = {
  currentVersion: '0.1.0',
  available: true,
  version: '0.2.0',
  notes: 'Release highlights',
  pubDate: '2026-12-20T08:00:00Z',
  releaseUrl: 'https://github.com/lzt-T/Nibdown/releases',
  canAutoInstall: true,
  sizeBytes: null,
  versionCode: null,
  platform: 'windows',
};

const androidUpdateFixture: UpdateCheckResult = {
  ...desktopUpdateFixture,
  platform: 'android',
  sizeBytes: 1024000,
  versionCode: 2000,
};

describe('updaterStore', () => {
  beforeEach(() => {
    window.localStorage.clear();
    usePreferencesStore.getState().setAutoCheckUpdate(true);
    usePreferencesStore.getState().setSkippedUpdateVersion(null);
    useUpdaterStore.getState().reset();
    vi.restoreAllMocks();
  });

  it('silences errors during background startup check', async () => {
    vi.spyOn(updaterService, 'checkForUpdate').mockRejectedValue({
      code: 'UPDATER_ERROR',
      message: 'network timeout',
    });

    const result = await useUpdaterStore.getState().checkForUpdate({ silent: true });
    expect(result).toBeNull();
    const state = useUpdaterStore.getState();
    expect(state.status).toBe('idle');
    expect(state.dialogOpen).toBe(false);
    expect(state.hasUnreadUpdate).toBe(false);
    expect(state.errorMessage).toBeNull();
  });

  it('suppresses skipped version on silent check but shows it on manual check', async () => {
    usePreferencesStore.getState().setSkippedUpdateVersion('0.2.0');
    vi.spyOn(updaterService, 'checkForUpdate').mockResolvedValue(desktopUpdateFixture);

    await useUpdaterStore.getState().checkForUpdate({ silent: true });
    expect(useUpdaterStore.getState().status).toBe('idle');
    expect(useUpdaterStore.getState().hasUnreadUpdate).toBe(false);
    expect(useUpdaterStore.getState().dialogOpen).toBe(false);

    await useUpdaterStore.getState().checkForUpdate({ silent: false });
    expect(useUpdaterStore.getState().status).toBe('available');
    expect(useUpdaterStore.getState().dialogOpen).toBe(true);
    expect(useUpdaterStore.getState().updateInfo?.version).toBe('0.2.0');
  });

  it('persists skipped version and clears unread indicator', async () => {
    vi.spyOn(updaterService, 'checkForUpdate').mockResolvedValue(desktopUpdateFixture);
    await useUpdaterStore.getState().checkForUpdate({ silent: true });
    expect(useUpdaterStore.getState().hasUnreadUpdate).toBe(true);

    useUpdaterStore.getState().skipCurrentVersion();
    expect(usePreferencesStore.getState().skippedUpdateVersion).toBe('0.2.0');
    expect(useUpdaterStore.getState().hasUnreadUpdate).toBe(false);
    expect(useUpdaterStore.getState().dialogOpen).toBe(false);
    expect(useUpdaterStore.getState().status).toBe('idle');
  });

  it('returns to available state when user cancels active download', async () => {
    let rejectDownload: ((reason?: unknown) => void) | undefined;
    vi.spyOn(updaterService, 'checkForUpdate').mockResolvedValue(desktopUpdateFixture);
    vi.spyOn(updaterService, 'downloadUpdate').mockImplementation(
      () =>
        new Promise<void>((_resolve, reject) => {
          rejectDownload = reject;
        }),
    );
    const cancelSpy = vi.spyOn(updaterService, 'cancelDownload').mockResolvedValue();

    await useUpdaterStore.getState().checkForUpdate({ silent: false });
    const downloadPromise = useUpdaterStore.getState().startDownload();
    expect(useUpdaterStore.getState().status).toBe('downloading');

    await useUpdaterStore.getState().cancelDownload();
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(useUpdaterStore.getState().status).toBe('available');
    expect(useUpdaterStore.getState().progress).toBeNull();

    rejectDownload?.({ code: 'UPDATE_CANCELLED', message: 'cancelled' });
    await downloadPromise;
    expect(useUpdaterStore.getState().status).toBe('available');
  });

  it('guides Android permission flow without losing ready APK and guards install', async () => {
    vi.spyOn(updaterService, 'checkForUpdate').mockResolvedValue(androidUpdateFixture);
    vi.spyOn(updaterService, 'downloadUpdate').mockResolvedValue();
    const canInstallSpy = vi
      .spyOn(updaterService, 'canInstallApk')
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);
    const installApkSpy = vi
      .spyOn(updaterService, 'installDownloadedApk')
      .mockResolvedValue();
    const runWithGuard = vi.fn((action: () => Promise<void> | void) => {
      void action();
    });

    await useUpdaterStore.getState().checkForUpdate({ silent: false });
    await useUpdaterStore.getState().startDownload();
    expect(useUpdaterStore.getState().status).toBe('ready');

    // 未授予定向安装未知应用权限时切换为权限引导，不触发安装也不丢弃下载态
    await useUpdaterStore.getState().requestInstall(runWithGuard);
    expect(useUpdaterStore.getState().status).toBe('permissionRequired');
    expect(runWithGuard).not.toHaveBeenCalled();

    // 用户从设置页授权返回后再次点击安装，直接通过脏检查护航并调起安装器
    await useUpdaterStore.getState().requestInstall(runWithGuard);
    expect(canInstallSpy).toHaveBeenCalledTimes(2);
    expect(runWithGuard).toHaveBeenCalledTimes(1);
    expect(installApkSpy).toHaveBeenCalledTimes(1);
  });

  it('passes desktop restart through dirty guard before installing update', async () => {
    vi.spyOn(updaterService, 'checkForUpdate').mockResolvedValue(desktopUpdateFixture);
    vi.spyOn(updaterService, 'downloadUpdate').mockResolvedValue();
    const restartSpy = vi
      .spyOn(updaterService, 'installAndRestart')
      .mockResolvedValue();
    const guardActions: Array<() => Promise<void> | void> = [];
    const runWithGuard = vi.fn((action: () => Promise<void> | void) => {
      guardActions.push(action);
    });

    await useUpdaterStore.getState().checkForUpdate({ silent: false });
    await useUpdaterStore.getState().startDownload();
    await useUpdaterStore.getState().requestInstall(runWithGuard);

    expect(runWithGuard).toHaveBeenCalledTimes(1);
    expect(restartSpy).not.toHaveBeenCalled();

    await guardActions[0]();
    expect(restartSpy).toHaveBeenCalledTimes(1);
  });
});
