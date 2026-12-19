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
  saveAndContinue: string;
  discardChanges: string;
  editorPlaceholder: string;
  sourcePlaceholder: string;
  saveBeforeImageError: string;
  imageTooLargeError: string;
  unsupportedImageError: string;
  fileAlreadyExistsError: string;
  invalidNameError: string;
  readOnlyError: string;
  unknownError: string;
  exportedNotice: string;
  importedNotice: string;
  untitledName: string;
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
    saveAndContinue: '保存并继续',
    discardChanges: '放弃更改',
    editorPlaceholder: '开始书写 Markdown，输入 / 唤起快捷菜单...',
    sourcePlaceholder: '在此编辑原始 Markdown 源码...',
    saveBeforeImageError: '请先保存或新建文档到磁盘，再插入本地图片。',
    imageTooLargeError: '图片体积超过 10 MB 上限，无法插入。',
    unsupportedImageError: '不支持的图片格式，请选择 PNG、JPG、GIF、WEBP 或 SVG。',
    fileAlreadyExistsError: '同名文件或文件夹已存在，请更换名称。',
    invalidNameError: '名称不能为空或包含非法字符。',
    readOnlyError: '当前文件为只读状态，无法保存更改。',
    unknownError: '操作未完成，请重试。',
    exportedNotice: '已成功导出笔记',
    importedNotice: '已导入到本地笔记空间',
    untitledName: '未命名笔记.md',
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
    saveAndContinue: 'Save & Continue',
    discardChanges: 'Discard',
    editorPlaceholder: 'Start writing Markdown, type / for commands...',
    sourcePlaceholder: 'Edit raw Markdown source here...',
    saveBeforeImageError: 'Please save the note to disk before inserting local images.',
    imageTooLargeError: 'Image exceeds the 10 MB size limit.',
    unsupportedImageError: 'Unsupported image format. Use PNG, JPG, GIF, WEBP, or SVG.',
    fileAlreadyExistsError: 'An item with this name already exists.',
    invalidNameError: 'Name cannot be empty or contain invalid characters.',
    readOnlyError: 'This file is read-only and cannot be modified.',
    unknownError: 'Action could not be completed. Please try again.',
    exportedNotice: 'Note exported successfully',
    importedNotice: 'Imported into local notes',
    untitledName: 'Untitled.md',
  },
};
