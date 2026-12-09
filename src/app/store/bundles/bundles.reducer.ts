import { createFeature, createReducer, on } from '@ngrx/store';
import { AppBundle, DemoSummary } from '../../core/models/bundle.model';
import { BundlesActions } from './bundles.actions';

export interface BundlesState {
  demos: DemoSummary[];
  activeBundle: AppBundle | null;
  loading: boolean;
  error: string | null;
}

const initialState: BundlesState = {
  demos: [],
  activeBundle: null,
  loading: false,
  error: null,
};

export const bundlesFeature = createFeature({
  name: 'bundles',
  reducer: createReducer(
    initialState,
    on(BundlesActions.loadDemosList, (state) => ({
      ...state,
      loading: true,
      error: null,
    })),
    on(BundlesActions.loadDemosListSuccess, (state, { demos }) => ({
      ...state,
      demos,
      loading: false,
    })),
    on(BundlesActions.loadDemosListFailure, (state, { error }) => ({
      ...state,
      loading: false,
      error,
    })),
    on(
      BundlesActions.loadStaticDemo,
      BundlesActions.loadLocalFolder,
      (state) => ({
        ...state,
        loading: true,
        error: null,
      }),
    ),
    on(BundlesActions.loadBundleSuccess, (state, { bundle }) => ({
      ...state,
      activeBundle: bundle,
      loading: false,
      error: null,
    })),
    on(BundlesActions.loadBundleFailure, (state, { error }) => ({
      ...state,
      loading: false,
      error,
    })),
  ),
});
