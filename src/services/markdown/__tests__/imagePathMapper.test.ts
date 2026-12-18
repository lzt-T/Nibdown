import { describe, expect, it } from 'vitest';
import {
  extractLocalPathFromProtocolUrl,
  toPortableMarkdown,
  toPreviewMarkdown,
} from '@/services/markdown/imagePathMapper';

const fakeBuildUri = (absPath: string) => {
  const normalized = absPath.startsWith('/') ? absPath : `/${absPath}`;
  return `http://nibdown-file.localhost${encodeURI(normalized)}`;
};

describe('imagePathMapper', () => {
  it('converts local relative image paths to protocol preview URLs and back losslessly', () => {
    const docDir = 'D:/Notes/work';
    const source = [
      '# 笔记标题',
      '',
      '![本地图片](./assets/photo.png)',
      '![含空格和中文](<assets/截图 示例.png> "标题")',
      '<img src="./assets/diagram.svg" alt="svg" />',
      '![远程图片](https://example.com/banner.png)',
    ].join('\n');

    const preview = toPreviewMarkdown(source, docDir, fakeBuildUri);
    expect(preview).toContain(
      '![本地图片](http://nibdown-file.localhost/D:/Notes/work/assets/photo.png)',
    );
    expect(preview).toContain(
      '![含空格和中文](http://nibdown-file.localhost/D:/Notes/work/assets/%E6%88%AA%E5%9B%BE%20%E7%A4%BA%E4%BE%8B.png "标题")',
    );
    expect(preview).toContain(
      '<img src="http://nibdown-file.localhost/D:/Notes/work/assets/diagram.svg" alt="svg" />',
    );
    expect(preview).toContain('![远程图片](https://example.com/banner.png)');

    const portable = toPortableMarkdown(preview, docDir);
    expect(portable).toContain('![本地图片](./assets/photo.png)');
    expect(portable).toContain('![含空格和中文](<./assets/截图 示例.png> "标题")');
    expect(portable).toContain('<img src="./assets/diagram.svg" alt="svg" />');
    expect(portable).toContain('![远程图片](https://example.com/banner.png)');
  });

  it('supports macOS/iOS custom scheme format and preserves code blocks untouched', () => {
    const docDir = '/Users/alice/Documents/notes';
    const source = [
      '示例行内代码 `![code](./assets/ignore.png)`',
      '',
      '```markdown',
      '![fenced](./assets/fenced.png)',
      '```',
      '',
      '![real](./assets/real.png)',
    ].join('\n');

    const preview = toPreviewMarkdown(
      source,
      docDir,
      (abs) => `nibdown-file://localhost${encodeURI(abs)}`,
    );
    expect(preview).toContain('`![code](./assets/ignore.png)`');
    expect(preview).toContain('![fenced](./assets/fenced.png)');
    expect(preview).toContain(
      '![real](nibdown-file://localhost/Users/alice/Documents/notes/assets/real.png)',
    );

    const portable = toPortableMarkdown(preview, docDir);
    expect(portable).toBe(source);
  });

  it('extracts decoded filesystem paths from both Windows and POSIX protocol URLs', () => {
    expect(
      extractLocalPathFromProtocolUrl(
        'http://nibdown-file.localhost/D:/Notes/assets/a%20b.png',
      ),
    ).toBe('D:/Notes/assets/a b.png');
    expect(
      extractLocalPathFromProtocolUrl(
        'nibdown-file://localhost/Users/demo/assets/pic.jpg',
      ),
    ).toBe('/Users/demo/assets/pic.jpg');
  });
});
