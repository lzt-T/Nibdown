import '@/styles/theme.css';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { EditorWorkspacePage } from '@/pages/editor-workspace';
import { usePreferencesStore } from '@/stores/preferencesStore';

/** Nibdown 应用根组件 */
export default function App() {
  const resolvedTheme = usePreferencesStore((state) => state.resolvedTheme);

  return (
    <TooltipProvider delayDuration={300}>
      <EditorWorkspacePage />
      <Toaster theme={resolvedTheme} />
    </TooltipProvider>
  );
}
