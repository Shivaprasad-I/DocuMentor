import { Injectable } from '@angular/core';
import { AppBundle, BundleManifest } from '../models/bundle.model';
import { FlowDefinition } from '../models/flow.model';

@Injectable({ providedIn: 'root' })
export class LocalFolderLoaderService {
  /**
   * Reads a local folder selected via <input type="file" webkitdirectory>
   * containing manifest.json, application.html, application.css, application.js, and flows/*.json.
   */
  async loadFromFileList(fileList: FileList): Promise<AppBundle> {
    const filesByRelativePath = new Map<string, File>();

    for (const file of Array.from(fileList)) {
      const rel = this.normalizeRelativePath(file.webkitRelativePath || file.name);
      filesByRelativePath.set(rel, file);
    }

    const manifestFile = filesByRelativePath.get('manifest.json');
    if (!manifestFile) {
      throw new Error(
        'Selected folder must contain a manifest.json file at its root.',
      );
    }

    const manifest = JSON.parse(await manifestFile.text()) as BundleManifest;

    const htmlFile = filesByRelativePath.get(this.cleanPath(manifest.files.html));
    const cssFile = filesByRelativePath.get(this.cleanPath(manifest.files.css));
    const jsFile = filesByRelativePath.get(this.cleanPath(manifest.files.js));

    if (!htmlFile) {
      throw new Error(`Missing HTML file "${manifest.files.html}" in selected folder.`);
    }

    const [html, css, js] = await Promise.all([
      htmlFile.text(),
      cssFile ? cssFile.text() : Promise.resolve(''),
      jsFile ? jsFile.text() : Promise.resolve(''),
    ]);

    const flows: FlowDefinition[] = [];
    for (const flowEntry of manifest.flows) {
      const flowFile = filesByRelativePath.get(this.cleanPath(flowEntry.file));
      if (!flowFile) {
        throw new Error(`Missing flow file "${flowEntry.file}" in selected folder.`);
      }
      flows.push(JSON.parse(await flowFile.text()) as FlowDefinition);
    }

    return {
      id: manifest.id,
      title: manifest.title,
      description: manifest.description,
      source: 'local-folder',
      html,
      css,
      js,
      flows,
    };
  }

  private normalizeRelativePath(rawPath: string): string {
    const parts = rawPath.replace(/\\/g, '/').split('/').filter(Boolean);
    // webkitRelativePath starts with the selected root folder name (e.g. "my-app/manifest.json")
    return parts.length > 1 ? parts.slice(1).join('/') : parts.join('/');
  }

  private cleanPath(path: string): string {
    return path.replace(/^\.\//, '').replace(/\\/g, '/');
  }
}
