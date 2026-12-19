import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useI18n } from '@/i18n/useI18n';
import type { I18nMessages } from '@/i18n/messages';
import type {
  UpdateCheckResult,
  UpdateProgressPayload,
} from '@/services/updater/updaterService';
import type { UpdateStatus } from '@/stores/updaterStore';

interface UpdateDialogProps {
  open: boolean;
  status: UpdateStatus;
  currentVersion: string | null;
  updateInfo: UpdateCheckResult | null;
  progress: UpdateProgressPayload | null;
  errorCode: string | null;
  errorMessage: string | null;
  onOpenChange: (open: boolean) => void;
  onStartDownload: () => void;
  onCancelDownload: () => void;
  onInstall: () => void;
  onSkipVersion: () => void;
  onOpenPermissionSettings: () => void;
  onOpenReleases: () => void;
}

// 错误码到双语提示文案的映射表
const ERROR_MESSAGE_KEY_MAP: Record<string, keyof I18nMessages> = {
  UPDATE_CHECKSUM_MISMATCH: 'updateErrorChecksum',
  UPDATE_NOT_CONFIGURED: 'updateErrorNotConfigured',
  UPDATE_NOT_SUPPORTED: 'updateErrorNotSupported',
};

/** 格式化字节数为人类可读体积（MB/KB） */
function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  if (bytes >= 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${bytes} B`;
}

/** 根据错误码解析对用户友好的双语错误说明 */
function resolveErrorDescription(
  errorCode: string | null,
  errorMessage: string | null,
  i18n: I18nMessages,
): string {
  const mappedKey = errorCode ? ERROR_MESSAGE_KEY_MAP[errorCode] : undefined;
  if (mappedKey) {
    return i18n[mappedKey];
  }
  if (errorMessage && /signature/i.test(errorMessage)) {
    return i18n.updateErrorChecksum;
  }
  return i18n.updateErrorNetwork;
}

/** 统一应用更新弹窗（桌面端与 Android 共用，按状态机展示检查、下载、权限引导与兜底） */
export function UpdateDialog({
  open,
  status,
  currentVersion,
  updateInfo,
  progress,
  errorCode,
  errorMessage,
  onOpenChange,
  onStartDownload,
  onCancelDownload,
  onInstall,
  onSkipVersion,
  onOpenPermissionSettings,
  onOpenReleases,
}: UpdateDialogProps) {
  const i18n = useI18n();
  const isAndroid = updateInfo?.platform === 'android';
  const targetVersion = updateInfo?.version ?? '';
  const displayCurrent = updateInfo?.currentVersion ?? currentVersion ?? '';
  const percent = progress?.percent ?? null;
  const manualOnly = Boolean(updateInfo?.available && !updateInfo.canAutoInstall);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && status === 'downloading') {
      // 下载中禁止误触遮罩关闭，引导使用明确的「取消下载」按钮
      return;
    }
    onOpenChange(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="w-[min(calc(100%-2rem),440px)]"
        showCloseButton={status !== 'downloading'}
        closeLabel={i18n.updateClose}
        onEscapeKeyDown={(event) => {
          if (status === 'downloading') event.preventDefault();
        }}
        onPointerDownOutside={(event) => {
          if (status === 'downloading') event.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {status === 'checking' && (
              <Loader2 className="size-4 animate-spin text-accent-brand" />
            )}
            {status === 'upToDate' && (
              <CheckCircle2 className="size-4 text-accent-brand" />
            )}
            {status === 'permissionRequired' && (
              <ShieldAlert className="size-4 text-accent-brand" />
            )}
            {status === 'error' && (
              <AlertCircle className="size-4 text-destructive" />
            )}
            <span>
              {status === 'upToDate'
                ? i18n.updateUpToDateTitle
                : status === 'ready'
                  ? i18n.updateReadyTitle
                  : status === 'permissionRequired'
                    ? i18n.updatePermissionTitle
                    : status === 'error'
                      ? i18n.updateErrorTitle
                      : i18n.updateDialogTitle}
            </span>
          </DialogTitle>
          <DialogDescription>
            {status === 'checking' && i18n.updateChecking}
            {status === 'upToDate' &&
              i18n.updateUpToDateDesc.replace('{version}', displayCurrent)}
            {status === 'available' &&
              (manualOnly
                ? i18n.updateManualOnlyDesc
                : i18n.updateAvailableDesc
                    .replace('{next}', targetVersion)
                    .replace('{current}', displayCurrent))}
            {status === 'downloading' && i18n.updateDownloading}
            {status === 'ready' &&
              (isAndroid
                ? i18n.updateReadyAndroidDesc
                : i18n.updateReadyDesktopDesc)}
            {status === 'permissionRequired' && i18n.updatePermissionDesc}
            {status === 'error' &&
              resolveErrorDescription(errorCode, errorMessage, i18n)}
          </DialogDescription>
        </DialogHeader>

        {(status === 'available' || status === 'ready') && updateInfo && (
          <div className="flex flex-col gap-1.5 rounded-md border border-border bg-surface/70 p-3">
            <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              <span>{i18n.updateReleaseNotes}</span>
              {updateInfo.sizeBytes ? (
                <span className="tabular-nums">
                  {formatBytes(updateInfo.sizeBytes)}
                </span>
              ) : null}
            </div>
            <div className="max-h-44 overflow-y-auto whitespace-pre-wrap break-words text-[13px] leading-relaxed text-foreground">
              {updateInfo.notes?.trim() || i18n.updateNoNotes}
            </div>
          </div>
        )}

        {status === 'downloading' && (
          <div className="flex flex-col gap-2 py-1">
            <div className="h-2 w-full overflow-hidden rounded-full bg-surface">
              <div
                className="h-full rounded-full bg-accent-brand transition-[width] duration-150"
                style={{ width: `${percent ?? 0}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
              <span>
                {progress
                  ? progress.totalBytes
                    ? `${formatBytes(progress.downloadedBytes)} / ${formatBytes(progress.totalBytes)}`
                    : formatBytes(progress.downloadedBytes)
                  : '0 B'}
              </span>
              {percent !== null && <span>{percent}%</span>}
            </div>
          </div>
        )}

        <DialogFooter className="flex-wrap justify-between gap-2 sm:justify-end">
          {status === 'checking' && (
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              {i18n.updateClose}
            </Button>
          )}

          {status === 'upToDate' && (
            <Button onClick={() => onOpenChange(false)}>
              {i18n.updateClose}
            </Button>
          )}

          {status === 'available' && (
            <>
              <Button
                variant="ghost"
                size="sm"
                className="mr-auto text-muted-foreground"
                onClick={onSkipVersion}
              >
                {i18n.updateSkipVersion}
              </Button>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                {i18n.updateLater}
              </Button>
              {manualOnly ? (
                <Button onClick={onOpenReleases}>
                  <ExternalLink />
                  <span>{i18n.updateOpenReleases}</span>
                </Button>
              ) : (
                <Button onClick={onStartDownload}>
                  <Download />
                  <span>
                    {isAndroid ? i18n.updateDownloadAndInstall : i18n.updateNow}
                  </span>
                </Button>
              )}
            </>
          )}

          {status === 'downloading' && (
            <Button variant="outline" onClick={onCancelDownload}>
              {i18n.updateCancelDownload}
            </Button>
          )}

          {status === 'ready' && (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                {i18n.updateLater}
              </Button>
              <Button onClick={onInstall}>
                <span>
                  {isAndroid
                    ? i18n.updateInstallNow
                    : i18n.updateRestartAndInstall}
                </span>
              </Button>
            </>
          )}

          {status === 'permissionRequired' && (
            <>
              <Button variant="outline" onClick={onOpenPermissionSettings}>
                {i18n.updateOpenSettings}
              </Button>
              <Button onClick={onInstall}>
                {i18n.updateRecheckAndInstall}
              </Button>
            </>
          )}

          {status === 'error' && (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                {i18n.updateClose}
              </Button>
              <Button onClick={onOpenReleases}>
                <ExternalLink />
                <span>{i18n.updateOpenReleases}</span>
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
