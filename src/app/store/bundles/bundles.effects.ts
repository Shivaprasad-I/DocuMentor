import { Injectable, inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { catchError, from, map, of, switchMap } from 'rxjs';
import { BundleLoader } from '../../core/loaders/bundle-loader';
import { LocalFolderLoaderService } from '../../core/loaders/local-folder-loader.service';
import { BundlesActions } from './bundles.actions';

@Injectable()
export class BundlesEffects {
  private readonly actions$ = inject(Actions);
  private readonly bundleLoader = inject(BundleLoader);
  private readonly localFolderLoader = inject(LocalFolderLoaderService);

  loadDemosList$ = createEffect(() =>
    this.actions$.pipe(
      ofType(BundlesActions.loadDemosList),
      switchMap(() =>
        this.bundleLoader.listDemos().pipe(
          map((demos) => BundlesActions.loadDemosListSuccess({ demos })),
          catchError((err: unknown) =>
            of(
              BundlesActions.loadDemosListFailure({
                error:
                  err instanceof Error
                    ? err.message
                    : 'Failed to load demos index.',
              }),
            ),
          ),
        ),
      ),
    ),
  );

  // Automatically load the first available static demo when demos list loads
  autoSelectFirstDemo$ = createEffect(() =>
    this.actions$.pipe(
      ofType(BundlesActions.loadDemosListSuccess),
      switchMap(({ demos }) => {
        if (!demos.length) {
          return of(
            BundlesActions.loadBundleFailure({
              error: 'No demo bundles listed in demos/index.json.',
            }),
          );
        }
        return of(BundlesActions.loadStaticDemo({ demoId: demos[0].id }));
      }),
    ),
  );

  loadStaticDemo$ = createEffect(() =>
    this.actions$.pipe(
      ofType(BundlesActions.loadStaticDemo),
      switchMap(({ demoId }) =>
        this.bundleLoader.loadDemo(demoId).pipe(
          map((bundle) => BundlesActions.loadBundleSuccess({ bundle })),
          catchError((err: unknown) =>
            of(
              BundlesActions.loadBundleFailure({
                error:
                  err instanceof Error
                    ? err.message
                    : `Failed to load demo "${demoId}".`,
              }),
            ),
          ),
        ),
      ),
    ),
  );

  loadLocalFolder$ = createEffect(() =>
    this.actions$.pipe(
      ofType(BundlesActions.loadLocalFolder),
      switchMap(({ files }) =>
        from(this.localFolderLoader.loadFromFileList(files)).pipe(
          map((bundle) => BundlesActions.loadBundleSuccess({ bundle })),
          catchError((err: unknown) =>
            of(
              BundlesActions.loadBundleFailure({
                error:
                  err instanceof Error
                    ? err.message
                    : 'Failed to read selected local folder.',
              }),
            ),
          ),
        ),
      ),
    ),
  );
}
