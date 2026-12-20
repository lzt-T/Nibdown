import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface SettingsRowProps {
  /** 设置项标题 */
  label: string;
  /** 可选辅助说明文案 */
  description?: string;
  /** 关联控件的 htmlFor 标识 */
  htmlFor?: string;
  /** 是否处于禁用淡化状态 */
  disabled?: boolean;
  /** 右侧交互控件 */
  children: ReactNode;
  /** 纵向布局（适合移动窄屏或选项较多的分段控件） */
  stacked?: boolean;
}

/** 设置中心通用行布局（左文案 + 右控件，或移动端纵向堆叠） */
export function SettingsRow({
  label,
  description,
  htmlFor,
  disabled = false,
  children,
  stacked = false,
}: SettingsRowProps) {
  return (
    <div
      className={cn(
        'flex gap-3 py-3.5',
        stacked
          ? 'flex-col items-stretch'
          : 'items-center justify-between',
        disabled && 'opacity-50',
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        {htmlFor ? (
          <label
            htmlFor={htmlFor}
            className="text-[13.5px] font-medium leading-snug text-foreground"
          >
            {label}
          </label>
        ) : (
          <span className="text-[13.5px] font-medium leading-snug text-foreground">
            {label}
          </span>
        )}
        {description && (
          <span className="text-[12px] leading-relaxed text-text-muted">
            {description}
          </span>
        )}
      </div>
      <div className={cn('shrink-0', stacked && 'w-full')}>{children}</div>
    </div>
  );
}

/** 分段单选控件选项 */
export interface SegmentedOption<T extends string | number> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string | number> {
  ariaLabel: string;
  value: T;
  options: ReadonlyArray<SegmentedOption<T>>;
  disabled?: boolean;
  fullWidth?: boolean;
  onChange: (value: T) => void;
}

/** 晴空釉瓷风格分段单选控件（复用全局轨道与激活滑块 Token） */
export function SegmentedControl<T extends string | number>({
  ariaLabel,
  value,
  options,
  disabled = false,
  fullWidth = false,
  onChange,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      aria-disabled={disabled}
      className={cn(
        'inline-flex h-[30px] items-center rounded-sm bg-segmented-track p-[2px]',
        fullWidth && 'flex w-full',
        disabled && 'pointer-events-none',
      )}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              'flex h-full items-center justify-center whitespace-nowrap rounded-[6px] border px-2.5 text-xs leading-none outline-none transition-[background-color,color,border-color,box-shadow] duration-150 focus-visible:ring-2 focus-visible:ring-ring/40',
              fullWidth && 'min-w-0 flex-1 px-1.5',
              selected
                ? 'border-segmented-active-border bg-segmented-active font-medium text-foreground shadow-glaze-sm'
                : 'border-transparent bg-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            <span className="truncate">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
