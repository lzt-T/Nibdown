import { Toaster as SonnerToaster, type ToasterProps } from 'sonner';
import type { ResolvedTheme } from '@/types/preferences';

interface AppToasterProps extends Omit<ToasterProps, 'theme'> {
  /** 由 Nibdown 主题 Store 解析后的实际深浅色主题 */
  theme: ResolvedTheme;
}

/** 纸墨风格 Sonner 通知队列容器（底部位置避让规则见 theme.css） */
function Toaster({ theme, ...props }: AppToasterProps) {
  return (
    <SonnerToaster
      theme={theme}
      position="bottom-center"
      visibleToasts={4}
      duration={3200}
      toastOptions={{
        classNames: {
          toast:
            'rounded-md border border-input bg-popover text-popover-foreground shadow-paper-md text-[13px] px-4 py-2.5',
          title: 'text-[13px] font-medium leading-snug',
          description: 'text-xs text-muted-foreground',
          error:
            'border-destructive text-destructive bg-popover',
        },
      }}
      {...props}
    />
  );
}

export { Toaster };
