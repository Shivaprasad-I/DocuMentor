import { TestBed } from '@angular/core/testing';
import { LocalFolderLoaderService } from './local-folder-loader.service';

function makeFileList(entries: Array<{ path: string; content: string }>): FileList {
  const files = entries.map((entry) => ({
    name: entry.path.split('/').pop() ?? entry.path,
    webkitRelativePath: entry.path,
    text: () => Promise.resolve(entry.content),
  }));
  return Object.assign(files, {
    item: (idx: number) => files[idx] ?? null,
  }) as unknown as FileList;
}

describe('LocalFolderLoaderService', () => {
  let service: LocalFolderLoaderService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(LocalFolderLoaderService);
  });

  it('loads manifest.json and flows/*.json from a picked folder', async () => {
    const fileList = makeFileList([
      {
        path: 'my-flows/manifest.json',
        content: JSON.stringify({
          id: 'my-app',
          title: 'My App',
          flows: [
            { id: 'login', title: 'Login', file: 'flows/login.json' },
          ],
        }),
      },
      {
        path: 'my-flows/flows/login.json',
        content: JSON.stringify({
          flowId: 'login',
          title: 'Login',
          steps: [
            {
              id: 's1',
              title: 'Click Sign In',
              target: 'button.login',
              advanceOn: 'click',
            },
          ],
        }),
      },
    ]);

    const bundle = await service.loadFromFileList(fileList);
    expect(bundle.id).toBe('my-app');
    expect(bundle.source).toBe('local-folder');
    expect(bundle.flows.length).toBe(1);
    expect(bundle.flows[0].flowId).toBe('login');
    expect(bundle.flows[0].steps[0].title).toBe('Click Sign In');
  });

  it('throws when manifest.json is missing', async () => {
    const fileList = makeFileList([
      { path: 'my-flows/flows/login.json', content: '{}' },
    ]);

    await expect(service.loadFromFileList(fileList)).rejects.toThrow(
      'Selected folder must contain a manifest.json file at its root.',
    );
  });

  it('throws when a flow file referenced by manifest.json is missing', async () => {
    const fileList = makeFileList([
      {
        path: 'my-flows/manifest.json',
        content: JSON.stringify({
          id: 'my-app',
          title: 'My App',
          flows: [
            { id: 'missing', title: 'Missing', file: 'flows/missing.json' },
          ],
        }),
      },
    ]);

    await expect(service.loadFromFileList(fileList)).rejects.toThrow(
      'Missing flow file "flows/missing.json" in selected folder.',
    );
  });
});
