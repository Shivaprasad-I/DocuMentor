import { createActionGroup, emptyProps, props } from '@ngrx/store';
import { AppBundle, DemoSummary } from '../../core/models/bundle.model';

export const BundlesActions = createActionGroup({
  source: 'Bundles',
  events: {
    'Load Demos List': emptyProps(),
    'Load Demos List Success': props<{ demos: DemoSummary[] }>(),
    'Load Demos List Failure': props<{ error: string }>(),

    'Load Static Demo': props<{ demoId: string }>(),
    'Load Local Folder': props<{ files: FileList }>(),
    'Load Bundle Success': props<{ bundle: AppBundle }>(),
    'Load Bundle Failure': props<{ error: string }>(),
  },
});
