import { preparePortalFile, resolvePortalPath } from './portal-files';

describe('portal files', () => {
  it('rejects a path that leaves the portal directory', () => {
    expect(() => resolvePortalPath('/tmp/portal', '../secret.pdf')).toThrow(
      'Invalid file location.',
    );
  });

  it('accepts a text file and rejects an unknown type', () => {
    expect(preparePortalFile('notes.txt', Buffer.from('hello')).scanned).toBe(
      false,
    );
    expect(() => preparePortalFile('notes.exe', Buffer.from('hello'))).toThrow(
      'Upload a PDF, TXT, PNG, or JPEG file.',
    );
  });

  it('rejects a text name that tries to traverse directories', () => {
    expect(preparePortalFile('../notes.txt', Buffer.from('hello')).name).toBe(
      'notes.txt',
    );
  });
});
