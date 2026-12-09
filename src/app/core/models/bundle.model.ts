import { FlowDefinition } from './flow.model';

export interface DemoSummary {
  id: string;
  title: string;
  description: string;
  path: string;
}

export interface FlowManifestEntry {
  id: string;
  title: string;
  description?: string;
  file: string;
}

export interface BundleManifest {
  id: string;
  title: string;
  description?: string;
  files: {
    html: string;
    css: string;
    js: string;
  };
  flows: FlowManifestEntry[];
}

export interface AppBundle {
  id: string;
  title: string;
  description?: string;
  source: 'static' | 'local-folder';
  baseHref?: string;
  html: string;
  css: string;
  js: string;
  flows: FlowDefinition[];
}
