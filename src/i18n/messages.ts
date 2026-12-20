import type { AppLocale } from '@/types/preferences';

/** 界面双语字典结构 */
export interface I18nMessages {
  appName: string;
  openFolder: string;
  openFile: string;
  importNote: string;
  exportNote: string;
  newNote: string;
  newFolder: string;
  save: string;
  saveNow: string;
  saving: string;
  saved: string;
  unsaved: string;
  saveFailed: string;
  retrySave: string;
  autoSave: string;
  readOnlyBadge: string;
  modeWysiwyg: string;
  modeSource: string;
  themeLight: string;
  themeDark: string;
  themeSystem: string;
  themeMenu: string;
  languageMenu: string;
  moreActions: string;
  localeZhCN: string;
  localeEnUS: string;
  toggleSidebar: string;
  sidebarTabFiles: string;
  sidebarTabOutline: string;
  sidebarRecentTitle: string;
  outlineSectionTitle: string;
  outlineEmptyTitle: string;
  outlineEmptyDesc: string;
  outlineAriaLabel: string;
  outlineExpandAll: string;
  outlineCollapseAll: string;
  outlineExpandSection: string;
  outlineCollapseSection: string;
  workspaceTitle: string;
  mobileNotesTitle: string;
  emptyWorkspaceTitle: string;
  emptyWorkspaceDesc: string;
  emptyDocumentTitle: string;
  emptyDocumentDesc: string;
  recentWorkspaces: string;
  recentFiles: string;
  rename: string;
  delete: string;
  confirmDeleteTitle: string;
  confirmDeleteDesc: string;
  createNoteTitle: string;
  createFolderTitle: string;
  renameEntryTitle: string;
  namePlaceholder: string;
  cancel: string;
  confirm: string;
  unsavedDialogTitle: string;
  unsavedDialogDesc: string;
  unsavedMultiDialogDesc: string;
  saveAndContinue: string;
  discardChanges: string;
  tabBarAriaLabel: string;
  closeTab: string;
  closeOtherTabs: string;
  closeTabsToRight: string;
  closeAllTabs: string;
  openTabsList: string;
  openDocumentsTitle: string;
  openDocumentsCount: string;
  tabLoadFailedError: string;
  editorPlaceholder: string;
  sourcePlaceholder: string;
  saveBeforeImageError: string;
  imageTooLargeError: string;
  unsupportedImageError: string;
  fileAlreadyExistsError: string;
  invalidNameError: string;
  readOnlyError: string;
  unsupportedExternalFileError: string;
  externalFileTooLargeError: string;
  externalFileReadFailedError: string;
  unknownError: string;
  exportedNotice: string;
  importedNotice: string;
  untitledName: string;
  checkForUpdates: string;
  autoCheckUpdate: string;
  currentVersionLabel: string;
  updateAvailableToast: string;
  viewUpdate: string;
  updateDialogTitle: string;
  updateChecking: string;
  updateUpToDateTitle: string;
  updateUpToDateDesc: string;
  updateAvailableDesc: string;
  updateReleaseNotes: string;
  updateNoNotes: string;
  updateNow: string;
  updateDownloadAndInstall: string;
  updateDownloading: string;
  updateCancelDownload: string;
  updateReadyTitle: string;
  updateReadyDesktopDesc: string;
  updateReadyAndroidDesc: string;
  updateRestartAndInstall: string;
  updateInstallNow: string;
  updateLater: string;
  updateSkipVersion: string;
  updatePermissionTitle: string;
  updatePermissionDesc: string;
  updateOpenSettings: string;
  updateRecheckAndInstall: string;
  updateManualOnlyDesc: string;
  updateOpenReleases: string;
  updateErrorTitle: string;
  updateErrorNetwork: string;
  updateErrorChecksum: string;
  updateErrorNotConfigured: string;
  updateErrorNotSupported: string;
  updateClose: string;
  settingsTitle: string;
  settingsClose: string;
  settingsCategoryGeneral: string;
  settingsCategoryEditor: string;
  settingsCategoryFiles: string;
  settingsCategoryAbout: string;
  themeLightShort: string;
  themeDarkShort: string;
  themeSystemShort: string;
  settingsFontSize: string;
  settingsFontSizeDesc: string;
  settingsPageWidth: string;
  settingsPageWidthCompact: string;
  settingsPageWidthStandard: string;
  settingsPageWidthWide: string;
  settingsPageWidthFull: string;
  settingsDefaultMode: string;
  settingsSourceLineWrap: string;
  settingsSourceLineNumbers: string;
  settingsAutoSaveDelay: string;
  settingsDelay500: string;
  settingsDelay1000: string;
  settingsDelay3000: string;
  settingsRestoreSession: string;
  settingsRestoreSessionDesc: string;
  settingsClearRecent: string;
  settingsClearRecentAction: string;
  settingsClearRecentEmpty: string;
  settingsClearRecentDone: string;
  settingsShortcutsTitle: string;
  shortcutSave: string;
  shortcutOpenFile: string;
  shortcutCloseTab: string;
  shortcutNextTab: string;
  shortcutPrevTab: string;
  shortcutJumpTab: string;
  shortcutToggleOutline: string;
  shortcutOpenSettings: string;
  settingsVersionUnknown: string;
}

export const MESSAGES: Record<AppLocale, I18nMessages> = {
  'zh-CN': {
    appName: 'Nibdown',
    openFolder: '打开文件夹',
    openFile: '打开文件',
    importNote: '导入笔记',
    exportNote: '导出笔记',
    newNote: '新建笔记',
    newFolder: '新建文件夹',
    save: '保存',
    saveNow: '立即保存',
    saving: '保存中...',
    saved: '已保存',
    unsaved: '未保存',
    saveFailed: '保存失败',
    retrySave: '重试',
    autoSave: '自动保存',
    readOnlyBadge: '只读',
    modeWysiwyg: '阅读写作',
    modeSource: '源码',
    themeLight: '浅色主题',
    themeDark: '深色主题',
    themeSystem: '跟随系统',
    themeMenu: '外观主题',
    languageMenu: '界面语言',
    moreActions: '更多操作',
    localeZhCN: '简体中文',
    localeEnUS: 'English',
    toggleSidebar: '切换侧边栏',
    sidebarTabFiles: '文件',
    sidebarTabOutline: '大纲',
    sidebarRecentTitle: '最近记录',
    outlineSectionTitle: '目录',
    outlineEmptyTitle: '暂无标题',
    outlineEmptyDesc: '使用 # 添加标题后，这里会自动生成目录。',
    outlineAriaLabel: '文档大纲',
    outlineExpandAll: '全部展开',
    outlineCollapseAll: '全部收起',
    outlineExpandSection: '展开子标题',
    outlineCollapseSection: '收起子标题',
    workspaceTitle: '工作区',
    mobileNotesTitle: '我的笔记',
    emptyWorkspaceTitle: '开始写作',
    emptyWorkspaceDesc: '打开本地文件夹作为工作区，或直接新建一篇 Markdown 笔记。',
    emptyDocumentTitle: '轻盈落笔，专注所思',
    emptyDocumentDesc: '从左侧选择一篇笔记，或点击上方新建与打开文件。',
    recentWorkspaces: '最近工作区',
    recentFiles: '最近文件',
    rename: '重命名',
    delete: '删除',
    confirmDeleteTitle: '确认删除',
    confirmDeleteDesc: '确定要删除“{name}”吗？此操作无法撤销。',
    createNoteTitle: '新建笔记',
    createFolderTitle: '新建文件夹',
    renameEntryTitle: '重命名',
    namePlaceholder: '请输入名称',
    cancel: '取消',
    confirm: '确定',
    unsavedDialogTitle: '有尚未保存的更改',
    unsavedDialogDesc: '当前笔记“{name}”还有未保存的修改，是否先保存再继续？',
    unsavedMultiDialogDesc: '以下 {count} 篇笔记还有未保存的修改，是否全部保存再继续？',
    saveAndContinue: '保存并继续',
    discardChanges: '放弃更改',
    tabBarAriaLabel: '已打开文档标签页',
    closeTab: '关闭',
    closeOtherTabs: '关闭其他',
    closeTabsToRight: '关闭右侧',
    closeAllTabs: '关闭全部',
    openTabsList: '已打开文档',
    openDocumentsTitle: '已打开文档',
    openDocumentsCount: '已打开 {count} 篇文档',
    tabLoadFailedError: '打开标签页失败',
    editorPlaceholder: '开始书写 Markdown，输入 / 唤起快捷菜单...',
    sourcePlaceholder: '在此编辑原始 Markdown 源码...',
    saveBeforeImageError: '请先保存或新建文档到磁盘，再插入本地图片。',
    imageTooLargeError: '图片体积超过 10 MB 上限，无法插入。',
    unsupportedImageError: '不支持的图片格式，请选择 PNG、JPG、GIF、WEBP 或 SVG。',
    fileAlreadyExistsError: '同名文件或文件夹已存在，请更换名称。',
    invalidNameError: '名称不能为空或包含非法字符。',
    readOnlyError: '当前文件为只读状态，无法保存更改。',
    unsupportedExternalFileError: '不支持打开该外部文件，仅支持 Markdown（.md / .markdown）或纯文本（.txt）文档。',
    externalFileTooLargeError: '外部文件超过 10 MB 大小上限，无法导入。',
    externalFileReadFailedError: '无法读取外部文件，请确认文件存在且授权未过期后重试。',
    unknownError: '操作未完成，请重试。',
    exportedNotice: '已成功导出笔记',
    importedNotice: '已导入到本地笔记空间',
    untitledName: '未命名笔记.md',
    checkForUpdates: '检查更新',
    autoCheckUpdate: '启动时自动检查更新',
    currentVersionLabel: '当前版本',
    updateAvailableToast: '发现新版本 v{version}',
    viewUpdate: '查看更新',
    updateDialogTitle: '软件更新',
    updateChecking: '正在检查更新…',
    updateUpToDateTitle: '已是最新版本',
    updateUpToDateDesc: '当前 Nibdown v{version} 已是最新正式版本。',
    updateAvailableDesc: '发现新版本 v{next}（当前 v{current}）。',
    updateReleaseNotes: '更新内容',
    updateNoNotes: '暂无更新说明。',
    updateNow: '立即更新',
    updateDownloadAndInstall: '下载并安装',
    updateDownloading: '正在下载更新…',
    updateCancelDownload: '取消下载',
    updateReadyTitle: '更新已准备就绪',
    updateReadyDesktopDesc: '更新包已通过安全校验。重启 Nibdown 即可完成安装（重启前会检查未保存的文档）。',
    updateReadyAndroidDesc: '安装包已完成完整性校验，确认后将调起系统安装器完成升级。',
    updateRestartAndInstall: '重启并安装',
    updateInstallNow: '立即安装',
    updateLater: '稍后提醒',
    updateSkipVersion: '跳过此版本',
    updatePermissionTitle: '需要安装权限',
    updatePermissionDesc: 'Android 8 及以上系统需要允许 Nibdown“安装未知应用”才能启动升级。授权后返回即可直接继续安装，无需重新下载。',
    updateOpenSettings: '前往系统设置',
    updateRecheckAndInstall: '已授权，继续安装',
    updateManualOnlyDesc: '当前安装包不支持应用内自动替换，请前往 GitHub Releases 手动下载最新版本。',
    updateOpenReleases: '前往 GitHub 下载',
    updateErrorTitle: '更新未完成',
    updateErrorNetwork: '检查或下载更新失败，请检查网络连接后重试，或前往发布页手动下载。',
    updateErrorChecksum: '安装包完整性校验未通过，已自动删除异常文件。请重试或前往发布页手动下载。',
    updateErrorNotConfigured: '当前构建尚未配置更新验签公钥，暂不支持应用内自动更新。',
    updateErrorNotSupported: '当前运行环境不支持应用内自动更新，请前往 GitHub Releases 手动下载。',
    updateClose: '关闭',
    settingsTitle: '设置',
    settingsClose: '关闭设置',
    settingsCategoryGeneral: '通用',
    settingsCategoryEditor: '编辑器',
    settingsCategoryFiles: '文件与保存',
    settingsCategoryAbout: '关于与更新',
    themeLightShort: '浅色',
    themeDarkShort: '深色',
    themeSystemShort: '跟随系统',
    settingsFontSize: '正文字号',
    settingsFontSizeDesc: '标题与源码视图按比例同步缩放',
    settingsPageWidth: '阅读行宽',
    settingsPageWidthCompact: '紧凑',
    settingsPageWidthStandard: '标准',
    settingsPageWidthWide: '宽幅',
    settingsPageWidthFull: '铺满',
    settingsDefaultMode: '默认视图',
    settingsSourceLineWrap: '源码自动换行',
    settingsSourceLineNumbers: '源码显示行号',
    settingsAutoSaveDelay: '自动保存延迟',
    settingsDelay500: '0.5 秒',
    settingsDelay1000: '1 秒',
    settingsDelay3000: '3 秒',
    settingsRestoreSession: '恢复上次打开的标签页',
    settingsRestoreSessionDesc: '启动或切换工作区时恢复上次浏览的文档',
    settingsClearRecent: '清空最近记录',
    settingsClearRecentAction: '清空',
    settingsClearRecentEmpty: '暂无记录',
    settingsClearRecentDone: '已清空最近打开记录',
    settingsShortcutsTitle: '常用快捷键',
    shortcutSave: '保存文档',
    shortcutOpenFile: '打开文件',
    shortcutCloseTab: '关闭当前标签',
    shortcutNextTab: '切换下一个标签',
    shortcutPrevTab: '切换上一个标签',
    shortcutJumpTab: '切换到第 1–9 个标签',
    shortcutToggleOutline: '切换文档大纲',
    shortcutOpenSettings: '打开设置',
    settingsVersionUnknown: '未知版本',
  },
  'en-US': {
    appName: 'Nibdown',
    openFolder: 'Open Folder',
    openFile: 'Open File',
    importNote: 'Import',
    exportNote: 'Export',
    newNote: 'New Note',
    newFolder: 'New Folder',
    save: 'Save',
    saveNow: 'Save Now',
    saving: 'Saving...',
    saved: 'Saved',
    unsaved: 'Unsaved',
    saveFailed: 'Save Failed',
    retrySave: 'Retry',
    autoSave: 'Auto-save',
    readOnlyBadge: 'Read Only',
    modeWysiwyg: 'Rich Text',
    modeSource: 'Source',
    themeLight: 'Light Theme',
    themeDark: 'Dark Theme',
    themeSystem: 'System Theme',
    themeMenu: 'Theme',
    languageMenu: 'Language',
    moreActions: 'More Actions',
    localeZhCN: '简体中文',
    localeEnUS: 'English',
    toggleSidebar: 'Toggle Sidebar',
    sidebarTabFiles: 'Files',
    sidebarTabOutline: 'Outline',
    sidebarRecentTitle: 'Recent',
    outlineSectionTitle: 'Contents',
    outlineEmptyTitle: 'No Headings',
    outlineEmptyDesc: 'Add headings with # to build an outline automatically.',
    outlineAriaLabel: 'Document outline',
    outlineExpandAll: 'Expand All',
    outlineCollapseAll: 'Collapse All',
    outlineExpandSection: 'Expand section',
    outlineCollapseSection: 'Collapse section',
    workspaceTitle: 'Workspace',
    mobileNotesTitle: 'My Notes',
    emptyWorkspaceTitle: 'Start Writing',
    emptyWorkspaceDesc: 'Open a local folder workspace or create a new Markdown note.',
    emptyDocumentTitle: 'Focused Markdown Writing',
    emptyDocumentDesc: 'Select a note from the sidebar or create a new file above.',
    recentWorkspaces: 'Recent Workspaces',
    recentFiles: 'Recent Files',
    rename: 'Rename',
    delete: 'Delete',
    confirmDeleteTitle: 'Delete Item',
    confirmDeleteDesc: 'Delete "{name}" permanently? This action cannot be undone.',
    createNoteTitle: 'New Note',
    createFolderTitle: 'New Folder',
    renameEntryTitle: 'Rename',
    namePlaceholder: 'Enter a name',
    cancel: 'Cancel',
    confirm: 'Confirm',
    unsavedDialogTitle: 'Unsaved Changes',
    unsavedDialogDesc: 'Save changes to "{name}" before continuing?',
    unsavedMultiDialogDesc: 'Save changes to the {count} notes below before continuing?',
    saveAndContinue: 'Save & Continue',
    discardChanges: 'Discard',
    tabBarAriaLabel: 'Open document tabs',
    closeTab: 'Close',
    closeOtherTabs: 'Close Others',
    closeTabsToRight: 'Close to the Right',
    closeAllTabs: 'Close All',
    openTabsList: 'Open Documents',
    openDocumentsTitle: 'Open Documents',
    openDocumentsCount: '{count} open documents',
    tabLoadFailedError: 'Failed to load tab',
    editorPlaceholder: 'Start writing Markdown, type / for commands...',
    sourcePlaceholder: 'Edit raw Markdown source here...',
    saveBeforeImageError: 'Please save the note to disk before inserting local images.',
    imageTooLargeError: 'Image exceeds the 10 MB size limit.',
    unsupportedImageError: 'Unsupported image format. Use PNG, JPG, GIF, WEBP, or SVG.',
    fileAlreadyExistsError: 'An item with this name already exists.',
    invalidNameError: 'Name cannot be empty or contain invalid characters.',
    readOnlyError: 'This file is read-only and cannot be modified.',
    unsupportedExternalFileError: 'Unsupported external file. Only Markdown (.md / .markdown) or plain text (.txt) files are supported.',
    externalFileTooLargeError: 'External file exceeds the 10 MB size limit.',
    externalFileReadFailedError: 'Failed to read the external file. Please ensure it is accessible and try again.',
    unknownError: 'Action could not be completed. Please try again.',
    exportedNotice: 'Note exported successfully',
    importedNotice: 'Imported into local notes',
    untitledName: 'Untitled.md',
    checkForUpdates: 'Check for Updates',
    autoCheckUpdate: 'Automatically check on startup',
    currentVersionLabel: 'Current version',
    updateAvailableToast: 'New version v{version} available',
    viewUpdate: 'View Update',
    updateDialogTitle: 'Software Update',
    updateChecking: 'Checking for updates…',
    updateUpToDateTitle: "You're up to date",
    updateUpToDateDesc: 'Nibdown v{version} is currently the latest stable release.',
    updateAvailableDesc: 'A new version v{next} is available (current: v{current}).',
    updateReleaseNotes: 'Release Notes',
    updateNoNotes: 'No release notes provided.',
    updateNow: 'Update Now',
    updateDownloadAndInstall: 'Download & Install',
    updateDownloading: 'Downloading update…',
    updateCancelDownload: 'Cancel Download',
    updateReadyTitle: 'Update Ready',
    updateReadyDesktopDesc: 'The update package has been verified. Restart Nibdown to finish installing (unsaved notes will be guarded).',
    updateReadyAndroidDesc: 'The APK passed integrity verification. Continue to open the system installer.',
    updateRestartAndInstall: 'Restart & Install',
    updateInstallNow: 'Install Now',
    updateLater: 'Later',
    updateSkipVersion: 'Skip This Version',
    updatePermissionTitle: 'Install Permission Required',
    updatePermissionDesc: 'Android 8+ requires allowing Nibdown to install unknown apps. Return here after enabling it to continue without re-downloading.',
    updateOpenSettings: 'Open Settings',
    updateRecheckAndInstall: 'I Allowed It, Install',
    updateManualOnlyDesc: 'This package format cannot update in place. Please download the latest release from GitHub Releases.',
    updateOpenReleases: 'Download on GitHub',
    updateErrorTitle: 'Update Failed',
    updateErrorNetwork: 'Could not check or download the update. Please check your connection or download manually from GitHub Releases.',
    updateErrorChecksum: 'Update package integrity check failed and the file was removed. Please try again or download manually.',
    updateErrorNotConfigured: 'This build does not have an updater public key configured yet.',
    updateErrorNotSupported: 'In-app updates are not supported in this environment. Please download manually from GitHub Releases.',
    updateClose: 'Close',
    settingsTitle: 'Settings',
    settingsClose: 'Close settings',
    settingsCategoryGeneral: 'General',
    settingsCategoryEditor: 'Editor',
    settingsCategoryFiles: 'Files & Storage',
    settingsCategoryAbout: 'About & Updates',
    themeLightShort: 'Light',
    themeDarkShort: 'Dark',
    themeSystemShort: 'System',
    settingsFontSize: 'Font Size',
    settingsFontSizeDesc: 'Headings and source view scale proportionally',
    settingsPageWidth: 'Page Width',
    settingsPageWidthCompact: 'Compact',
    settingsPageWidthStandard: 'Standard',
    settingsPageWidthWide: 'Wide',
    settingsPageWidthFull: 'Full',
    settingsDefaultMode: 'Default View',
    settingsSourceLineWrap: 'Source Line Wrap',
    settingsSourceLineNumbers: 'Source Line Numbers',
    settingsAutoSaveDelay: 'Auto-save Delay',
    settingsDelay500: '0.5s',
    settingsDelay1000: '1s',
    settingsDelay3000: '3s',
    settingsRestoreSession: 'Restore Open Tabs',
    settingsRestoreSessionDesc: 'Reopen previous tabs on startup or workspace switch',
    settingsClearRecent: 'Clear Recent History',
    settingsClearRecentAction: 'Clear',
    settingsClearRecentEmpty: 'Empty',
    settingsClearRecentDone: 'Recent history cleared',
    settingsShortcutsTitle: 'Keyboard Shortcuts',
    shortcutSave: 'Save Document',
    shortcutOpenFile: 'Open File',
    shortcutCloseTab: 'Close Tab',
    shortcutNextTab: 'Next Tab',
    shortcutPrevTab: 'Previous Tab',
    shortcutJumpTab: 'Jump to Tab 1–9',
    shortcutToggleOutline: 'Toggle Outline',
    shortcutOpenSettings: 'Open Settings',
    settingsVersionUnknown: 'Unknown',
  },
};
