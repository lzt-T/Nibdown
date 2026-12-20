import {
  SegmentedControl,
  SettingsRow,
} from '@/components/SettingsDialog/SettingsRow';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { useI18n } from '@/i18n/useI18n';
import { usePreferencesStore } from '@/stores/preferencesStore';
import type { AutoSaveDelayMs } from '@/types/preferences';

interface FilesSectionProps {
  /** 移动端自动隐藏桌面端专属清空最近记录操作 */
  isMobile: boolean;
  /** 清空最近记录完成后的轻量提示回调 */
  onClearedRecent?: () => void;
}

/** 文件与保存设置栏目（自动保存开关/延迟、会话恢复与清空最近记录） */
export function FilesSection({ isMobile, onClearedRecent }: FilesSectionProps) {
  const i18n = useI18n();
  const autoSave = usePreferencesStore((state) => state.autoSave);
  const autoSaveDelayMs = usePreferencesStore((state) => state.autoSaveDelayMs);
  const restoreLastSession = usePreferencesStore(
    (state) => state.restoreLastSession,
  );
  const recentWorkspaces = usePreferencesStore(
    (state) => state.recentWorkspaces,
  );
  const recentFiles = usePreferencesStore((state) => state.recentFiles);
  const setAutoSave = usePreferencesStore((state) => state.setAutoSave);
  const setAutoSaveDelayMs = usePreferencesStore(
    (state) => state.setAutoSaveDelayMs,
  );
  const setRestoreLastSession = usePreferencesStore(
    (state) => state.setRestoreLastSession,
  );
  const clearRecentHistory = usePreferencesStore(
    (state) => state.clearRecentHistory,
  );

  const hasRecentHistory =
    recentWorkspaces.length > 0 || recentFiles.length > 0;

  const delayOptions: ReadonlyArray<{ value: AutoSaveDelayMs; label: string }> =
    [
      { value: 500, label: i18n.settingsDelay500 },
      { value: 1000, label: i18n.settingsDelay1000 },
      { value: 3000, label: i18n.settingsDelay3000 },
    ];

  const handleClearRecent = () => {
    clearRecentHistory();
    onClearedRecent?.();
  };

  return (
    <div className="flex flex-col divide-y divide-border">
      <SettingsRow label={i18n.autoSave} htmlFor="nb-setting-auto-save">
        <Switch
          id="nb-setting-auto-save"
          checked={autoSave}
          onCheckedChange={setAutoSave}
        />
      </SettingsRow>

      <SettingsRow label={i18n.settingsAutoSaveDelay} disabled={!autoSave}>
        <SegmentedControl
          ariaLabel={i18n.settingsAutoSaveDelay}
          value={autoSaveDelayMs}
          options={delayOptions}
          disabled={!autoSave}
          onChange={setAutoSaveDelayMs}
        />
      </SettingsRow>

      <SettingsRow
        label={i18n.settingsRestoreSession}
        description={i18n.settingsRestoreSessionDesc}
        htmlFor="nb-setting-restore-session"
      >
        <Switch
          id="nb-setting-restore-session"
          checked={restoreLastSession}
          onCheckedChange={setRestoreLastSession}
        />
      </SettingsRow>

      {!isMobile && (
        <SettingsRow label={i18n.settingsClearRecent}>
          <Button
            variant="outline"
            size="sm"
            disabled={!hasRecentHistory}
            onClick={handleClearRecent}
          >
            {hasRecentHistory
              ? i18n.settingsClearRecentAction
              : i18n.settingsClearRecentEmpty}
          </Button>
        </SettingsRow>
      )}
    </div>
  );
}
