import { Routes } from '@angular/router';
import { PlayerShellComponent } from './features/player/player-shell/player-shell';

export const routes: Routes = [
  { path: '', component: PlayerShellComponent },
  { path: '**', redirectTo: '' },
];
