import { Observable } from 'rxjs';
import { AppBundle, DemoSummary } from '../models/bundle.model';

/**
 * Contract for loading application bundles.
 * Swap providers in app.config.ts to move from static files to a backend or desktop FS.
 */
export abstract class BundleLoader {
  abstract listDemos(): Observable<DemoSummary[]>;
  abstract loadDemo(demoId: string): Observable<AppBundle>;
}
