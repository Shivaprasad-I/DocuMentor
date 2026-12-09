import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, map, switchMap } from 'rxjs';
import { AppBundle, BundleManifest, DemoSummary } from '../models/bundle.model';
import { FlowDefinition } from '../models/flow.model';
import { BundleLoader } from './bundle-loader';

@Injectable()
export class StaticBundleLoaderService extends BundleLoader {
  private readonly http = inject(HttpClient);
  private readonly demosIndexUrl = 'demos/index.json';

  listDemos(): Observable<DemoSummary[]> {
    return this.http.get<DemoSummary[]>(this.demosIndexUrl);
  }

  loadDemo(demoId: string): Observable<AppBundle> {
    return this.listDemos().pipe(
      map((demos) => {
        const match = demos.find((d) => d.id === demoId);
        if (!match) {
          throw new Error(`Demo "${demoId}" was not found in demos/index.json`);
        }
        return match.path.replace(/\/$/, '');
      }),
      switchMap((basePath) =>
        this.http.get<BundleManifest>(`${basePath}/manifest.json`).pipe(
          switchMap((manifest) => {
            const html$ = this.http.get(`${basePath}/${manifest.files.html}`, {
              responseType: 'text',
            });
            const css$ = this.http.get(`${basePath}/${manifest.files.css}`, {
              responseType: 'text',
            });
            const js$ = this.http.get(`${basePath}/${manifest.files.js}`, {
              responseType: 'text',
            });
            const flows$ = forkJoin(
              manifest.flows.map((entry) =>
                this.http.get<FlowDefinition>(`${basePath}/${entry.file}`),
              ),
            );

            return forkJoin({ html: html$, css: css$, js: js$, flows: flows$ }).pipe(
              map(({ html, css, js, flows }) => ({
                id: manifest.id,
                title: manifest.title,
                description: manifest.description,
                source: 'static' as const,
                baseHref: `${basePath}/`,
                html,
                css,
                js,
                flows,
              })),
            );
          }),
        ),
      ),
    );
  }
}
