/** 品牌标识组件属性 */
export interface BrandMarkProps {
  /** 外部尺寸与布局类名 */
  className?: string;
  /** tile 为带圆角瓷底的应用徽标，glyph 为仅包含衬线 N 与光标的纯图形 */
  variant?: 'tile' | 'glyph';
}

const SERIF_N_PATH =
  'M195 232 H333 L607 620 V308 Q607 254 549 254 V232 H709 V254 Q651 254 651 308 V792 H613 L297 344 V716 Q297 770 355 770 V792 H195 V770 Q253 770 253 716 V308 Q253 254 195 254 Z';

/** Nibdown 品牌标识（编辑部衬线 N 与钴蓝光标） */
export function BrandMark({ className, variant = 'tile' }: BrandMarkProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1024 1024"
      className={className}
      fill="none"
    >
      {variant === 'tile' && (
        <rect
          x="14"
          y="14"
          width="996"
          height="996"
          rx="220"
          fill="var(--nb-bg-elevated)"
          stroke="var(--nb-border-strong)"
          strokeWidth="28"
        />
      )}
      <path
        d={SERIF_N_PATH}
        fill={variant === 'tile' ? 'var(--nb-text-primary)' : 'currentColor'}
      />
      <rect
        x="781"
        y="228"
        width="48"
        height="568"
        rx="24"
        fill="var(--nb-accent)"
      />
    </svg>
  );
}
