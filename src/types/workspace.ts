/** 工作区文件树节点 */
export interface WorkspaceNode {
  name: string;
  path: string;
  isDir: boolean;
  children: WorkspaceNode[];
}

/** 当前运行平台环境 */
export interface AppEnvironment {
  platform: 'windows' | 'macos' | 'android' | 'ios' | 'linux';
  isMobile: boolean;
}

/** 侧边栏与移动端抽屉当前激活页签 */
export type SidebarTab = 'files' | 'outline';

/** 移动端默认文档空间初始化返回结果 */
export interface MobileWorkspaceInit {
  rootPath: string;
  tree: WorkspaceNode[];
  defaultDocPath: string | null;
}
