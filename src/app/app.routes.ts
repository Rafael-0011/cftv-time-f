import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'sync',
    pathMatch: 'full'
  },
  {
    path: 'sync',
    loadComponent: () =>
      import('./features/cftv-sync/cftv-sync').then((m) => m.CftvSync),
    title: 'Sincronização CFTV | Oranco CFTV'
  },
  {
    path: '**',
    redirectTo: 'sync'
  }
];
