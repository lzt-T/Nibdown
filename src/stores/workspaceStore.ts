import { create } from 'zustand';
import type { WorkspaceNode } from '@/types/workspace';

interface WorkspaceState {
  isMobile: boolean;
  workspaceRoot: string | null;
  fileTree: WorkspaceNode[];
  sidebarOpen: boolean;
  mobileDrawerOpen: boolean;
  loading: boolean;
  setEnvironment: (isMobile: boolean) => void;
  setWorkspace: (rootPath: string | null, tree: WorkspaceNode[]) => void;
  setFileTree: (tree: WorkspaceNode[]) => void;
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
  setMobileDrawerOpen: (open: boolean) => void;
  setLoading: (loading: boolean) => void;
}

/** 工作区目录树与导航栏状态 Store */
export const useWorkspaceStore = create<WorkspaceState>((set) => ({
  isMobile: false,
  workspaceRoot: null,
  fileTree: [],
  sidebarOpen: true,
  mobileDrawerOpen: false,
  loading: false,

  setEnvironment(isMobile) {
    set({
      isMobile,
      sidebarOpen: !isMobile,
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

  toggleSidebar() {
    set((state) => ({ sidebarOpen: !state.sidebarOpen }));
  },

  setMobileDrawerOpen(mobileDrawerOpen) {
    set({ mobileDrawerOpen });
  },

  setLoading(loading) {
    set({ loading });
  },
}));
