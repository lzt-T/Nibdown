import type { ComponentProps } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import { cn } from '@/lib/utils';

/** 纸墨风格按钮样式变体映射 */
const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-sm border border-transparent text-[12.5px] font-medium outline-none transition-[background-color,color,border-color,filter,transform] duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background active:scale-[0.98] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default:
          'bg-primary text-primary-foreground shadow-paper-sm hover:brightness-105',
        destructive:
          'bg-destructive text-destructive-foreground shadow-paper-sm hover:brightness-105',
        outline:
          'border-input bg-card text-foreground shadow-paper-sm hover:bg-hover',
        secondary:
          'bg-secondary text-secondary-foreground hover:bg-active',
        ghost:
          'bg-transparent text-muted-foreground hover:bg-hover hover:text-foreground active:bg-active',
        link: 'h-auto border-none bg-transparent p-0 text-accent-brand underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-[30px] px-3',
        sm: 'h-7 px-2.5 text-xs',
        xs: 'h-6 px-2 text-[11.5px]',
        icon: 'size-[30px] p-0',
        'icon-sm': 'size-7 p-0',
        'icon-xs': 'size-6 rounded-[4px] p-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends ComponentProps<'button'>,
    VariantProps<typeof buttonVariants> {
  /** 是否将样式直接合并到子元素 */
  asChild?: boolean;
}

/** 通用按钮原语 */
function Button({
  className,
  variant,
  size,
  asChild = false,
  type = 'button',
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot.Root : 'button';

  return (
    <Comp
      data-slot="button"
      type={asChild ? undefined : type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}

export { Button, buttonVariants };
