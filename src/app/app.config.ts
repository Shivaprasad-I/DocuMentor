import { provideHttpClient } from '@angular/common/http';
import {
  ApplicationConfig,
  isDevMode,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideEffects } from '@ngrx/effects';
import { provideState, provideStore } from '@ngrx/store';
import { provideStoreDevtools } from '@ngrx/store-devtools';
import { routes } from './app.routes';
import { BundleLoader } from './core/loaders/bundle-loader';
import { StaticBundleLoaderService } from './core/loaders/static-bundle-loader.service';
import { BundlesEffects } from './store/bundles/bundles.effects';
import { bundlesFeature } from './store/bundles/bundles.reducer';
import { PlayerEffects } from './store/player/player.effects';
import { playerFeature } from './store/player/player.reducer';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(),
    provideRouter(routes),
    { provide: BundleLoader, useClass: StaticBundleLoaderService },
    provideStore(),
    provideState(bundlesFeature),
    provideState(playerFeature),
    provideEffects(BundlesEffects, PlayerEffects),
    provideStoreDevtools({
      maxAge: 30,
      logOnly: !isDevMode(),
    }),
  ],
};
