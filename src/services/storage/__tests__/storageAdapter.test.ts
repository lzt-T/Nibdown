import { beforeEach, describe, expect, it, vi } from 'vitest';

const invokeMock = vi.fn();
const openMock = vi.fn();
const saveMock = vi.fn();
const readTextFileMock = vi.fn();
const writeTextFileMock = vi.fn();

vi.mock('@tauri-apps/api/core', () => ({
  invoke: invokeMock,
}));

vi.mock('@tauri-apps/plugin-dialog', () => ({
  open: openMock,
  save: saveMock,
}));

vi.mock('@tauri-apps/plugin-fs', () => ({
  readTextFile: readTextFileMock,
  writeTextFile: writeTextFileMock,
}));

describe('tauriStorageAdapter', () => {
  beforeEach(() => {
    invokeMock.mockReset();
    openMock.mockReset();
    saveMock.mockReset();
    readTextFileMock.mockReset();
    writeTextFileMock.mockReset();
  });

  it('forwards workspace commands with camelCase payload', async () => {
    const { tauriStorageAdapter } = await import(
      '@/services/storage/tauriStorageAdapter'
    );
    invokeMock.mockResolvedValueOnce([]);

    const tree = await tauriStorageAdapter.openWorkspace('D:/Notes');
    expect(tree).toEqual([]);
    expect(invokeMock).toHaveBeenCalledWith('open_workspace', {
      rootPath: 'D:/Notes',
    });
  });

  it('normalizes structured backend errors with code and message', async () => {
    const { tauriStorageAdapter } = await import(
      '@/services/storage/tauriStorageAdapter'
    );
    invokeMock.mockRejectedValueOnce({
      code: 'READ_ONLY',
      message: '文件为只读状态',
    });

    await expect(
      tauriStorageAdapter.saveDocument('D:/Notes/a.md', 'hello'),
    ).rejects.toMatchObject({
      code: 'READ_ONLY',
      message: '文件为只读状态',
    });
  });

  it('imports external markdown on mobile using system picker and fs plugin', async () => {
    const { tauriStorageAdapter } = await import(
      '@/services/storage/tauriStorageAdapter'
    );
    openMock.mockResolvedValueOnce('content://docs/guide.md');
    readTextFileMock.mockResolvedValueOnce('# Guide');
    invokeMock.mockResolvedValueOnce({
      path: '/data/notes/guide.md',
      name: 'guide.md',
      parentDir: '/data/notes',
      content: '# Guide',
      readOnly: false,
    });

    const doc = await tauriStorageAdapter.importExternalMarkdown();
    expect(doc?.name).toBe('guide.md');
    expect(invokeMock).toHaveBeenCalledWith('import_markdown_to_mobile_root', {
      suggestedName: 'guide.md',
      content: '# Guide',
    });
  });
});
