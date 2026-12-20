import { create } from 'zustand';
import { isDesktopNarrowViewport } from '@/hooks/useDesktopNarrowViewport';
import type { SidebarTab, WorkspaceNode } from '@/types/workspace';

interface WorkspaceState {
  isMobile: boolean;
  workspaceRoot: string | null;
  fileTree: WorkspaceNode[];
  sidebarOpen: boolean;
  sidebarTab: SidebarTab;
  mobileDrawerOpen: boolean;
  mobileTabSwitcherOpen: boolean;
  loading: boolean;
  setEnvironment: (isMobile: boolean) => void;
  setWorkspace: (rootPath: string | null, tree: WorkspaceNode[]) => void;
  setFileTree: (tree: WorkspaceNode[]) => void;
  setSidebarOpen: (open: boolean) => void;
  setSidebarTab: (tab: SidebarTab) => void;
  toggleSidebar: () => void;
  toggleOutlinePanel: () => void;
  setMobileDrawerOpen: (open: boolean) => void;
  setMobileTabSwitcherOpen: (open: boolean) => void;
  setLoading: (loading: boolean) => void;
}

/** 工作区目录树与导航栏状态 Store */
export const useWorkspaceStore = create<WorkspaceState>((set) => ({
  isMobile: false,
  workspaceRoot: null,
  fileTree: [],
  sidebarOpen: true,
  sidebarTab: 'files',
  mobileDrawerOpen: false,
  mobileTabSwitcherOpen: false,
  loading: false,

  setEnvironment(isMobile) {
    set({
      isMobile,
      // 桌面端冷启动即处于窄窗时保持侧栏收起，避免异步初始化瞬间闪出浮层抽屉
      sidebarOpen: !isMobile && !isDesktopNarrowViewport(),
    });
  },

  setWorkspace(workspaceRoot, fileTree) {
    set({ workspaceRoot, fileTree });
  },

  setFileTree(fileTree) {
    set({ fileTree });
  },

  setSidebarOpen(sidebarOpen) {
    set({ sidebarOpen });
  },

  setSidebarTab(sidebarTab) {
    set({ sidebarTab });
  },

  toggleSidebar() {
    set((state) => ({ sidebarOpen: !state.sidebarOpen }));
  },

  toggleOutlinePanel() {
    set((state) =>
      !state.sidebarOpen || state.sidebarTab !== 'outline'
        ? { sidebarOpen: true, sidebarTab: 'outline' }
        : { sidebarTab: 'files' },
    );
  },

  setMobileDrawerOpen(mobileDrawerOpen) {
    set({ mobileDrawerOpen });
  },

  setMobileTabSwitcherOpen(mobileTabSwitcherOpen) {
    set({ mobileTabSwitcherOpen });
  },

  setLoading(loading) {
    set({ loading });
  },
}));
