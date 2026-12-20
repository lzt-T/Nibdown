import { RefreshCw } from 'lucide-react';
import { BrandMark } from '@/components/BrandMark';
import { SettingsRow } from '@/components/SettingsDialog/SettingsRow';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { useI18n } from '@/i18n/useI18n';
import { usePreferencesStore } from '@/stores/preferencesStore';

interface AboutSectionProps {
  /** 移动端隐藏桌面端专属快捷键速查表 */
  isMobile: boolean;
  currentVersion: string | null;
  hasUnreadUpdate: boolean;
  onCheckForUpdate: () => void;
}

/** 判断当前是否为 Apple 桌面平台以展示对应快捷键修饰符 */
function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /mac/i.test(navigator.platform || navigator.userAgent);
}

/** 关于与更新设置栏目（版本号、手动/自动更新检查与桌面端快捷键速查） */
export function AboutSection({
  isMobile,
  currentVersion,
  hasUnreadUpdate,
  onCheckForUpdate,
}: AboutSectionProps) {
  const i18n = useI18n();
  const autoCheckUpdate = usePreferencesStore((state) => state.autoCheckUpdate);
  const setAutoCheckUpdate = usePreferencesStore(
    (state) => state.setAutoCheckUpdate,
  );

  const modKey = isMacPlatform() ? '⌘' : 'Ctrl+';
  const shiftKey = isMacPlatform() ? '⇧' : 'Shift+';

  const shortcuts: ReadonlyArray<{ label: string; keys: string }> = [
    { label: i18n.shortcutSave, keys: `${modKey}S` },
    { label: i18n.shortcutOpenFile, keys: `${modKey}O` },
    { label: i18n.shortcutCloseTab, keys: `${modKey}W` },
    { label: i18n.shortcutNextTab, keys: 'Ctrl+Tab' },
    { label: i18n.shortcutPrevTab, keys: 'Ctrl+Shift+Tab' },
    { label: i18n.shortcutJumpTab, keys: `${modKey}1–9` },
    { label: i18n.shortcutToggleOutline, keys: `${modKey}${shiftKey}L` },
    { label: i18n.shortcutOpenSettings, keys: `${modKey},` },
  ];

  const versionText = currentVersion
    ? `Nibdown v${currentVersion}`
    : `${i18n.appName} (${i18n.settingsVersionUnknown})`;

  return (
    <div className="flex flex-col divide-y divide-border">
      <div className="flex items-center justify-between gap-3 pb-4">
        <div className="flex min-w-0 items-center gap-3">
          <BrandMark className="size-9 shrink-0" />
          <div className="flex min-w-0 flex-col">
            <span className="text-[14px] font-semibold text-foreground">
              {i18n.appName}
            </span>
            <span className="text-[12px] text-text-muted tabular-nums">
              {versionText}
            </span>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="relative shrink-0"
          onClick={onCheckForUpdate}
        >
          <RefreshCw className="size-3.5" />
          <span>{i18n.checkForUpdates}</span>
          {hasUnreadUpdate && (
            <span
              className="ml-0.5 size-1.5 shrink-0 rounded-full bg-accent-brand"
              aria-hidden="true"
            />
          )}
        </Button>
      </div>

      <SettingsRow
        label={i18n.autoCheckUpdate}
        htmlFor="nb-setting-auto-check-update"
      >
        <Switch
          id="nb-setting-auto-check-update"
          checked={autoCheckUpdate}
          onCheckedChange={setAutoCheckUpdate}
        />
      </SettingsRow>

      {!isMobile && (
        <div className="pt-4">
          <h3 className="m-0 mb-2.5 text-[12px] font-medium text-text-muted">
            {i18n.settingsShortcutsTitle}
          </h3>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {shortcuts.map((item) => (
              <div
                key={item.keys}
                className="flex items-center justify-between gap-2 rounded-sm bg-surface/65 px-2.5 py-1.5"
              >
                <span className="truncate text-[12px] text-muted-foreground">
                  {item.label}
                </span>
                <kbd className="shrink-0 rounded-[4px] border border-border bg-popover px-1.5 py-0.5 font-mono text-[10.5px] leading-none text-foreground tabular-nums">
                  {item.keys}
                </kbd>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
