import { provideHttpClient } from '@angular/common/http';
import {
  ApplicationConfig,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideEffects } from '@ngrx/effects';
import { provideState, provideStore } from '@ngrx/store';
import { routes } from './app.routes';
import { BridgeTransport } from './core/bridge/bridge-transport';
import { ExtensionBridgeService } from './core/bridge/extension-bridge.service';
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
    { provide: BridgeTransport, useClass: ExtensionBridgeService },
    provideStore(),
    provideState(bundlesFeature),
    provideState(playerFeature),
    provideEffects(BundlesEffects, PlayerEffects),
  ],
};
