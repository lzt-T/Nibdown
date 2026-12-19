import { RefreshCw } from 'lucide-react';
import {
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu';
import { useI18n } from '@/i18n/useI18n';

interface UpdateMenuItemsProps {
  currentVersion: string | null;
  autoCheckUpdate: boolean;
  hasUnreadUpdate: boolean;
  onCheckForUpdate: () => void;
  onToggleAutoCheckUpdate: (enabled: boolean) => void;
}

/** 顶栏更多菜单内共用的更新操作项（桌面端与移动端共用） */
export function UpdateMenuItems({
  currentVersion,
  autoCheckUpdate,
  hasUnreadUpdate,
  onCheckForUpdate,
  onToggleAutoCheckUpdate,
}: UpdateMenuItemsProps) {
  const i18n = useI18n();

  return (
    <>
      <DropdownMenuItem onSelect={onCheckForUpdate}>
        <RefreshCw />
        <span className="flex-1">{i18n.checkForUpdates}</span>
        {hasUnreadUpdate && (
          <span
            className="size-1.5 shrink-0 rounded-full bg-accent-brand"
            aria-hidden="true"
          />
        )}
        {currentVersion && (
          <span className="text-[11px] text-text-muted tabular-nums">
            v{currentVersion}
          </span>
        )}
      </DropdownMenuItem>
      <DropdownMenuCheckboxItem
        checked={autoCheckUpdate}
        onCheckedChange={(checked) =>
          onToggleAutoCheckUpdate(checked === true)
        }
      >
        <span>{i18n.autoCheckUpdate}</span>
      </DropdownMenuCheckboxItem>
    </>
  );
}
