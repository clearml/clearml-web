import {provideStoreDevtools} from '@ngrx/store-devtools';
import {Type} from '@angular/core';

export const extCoreConfig = [
  provideStoreDevtools({
    maxAge: 75,
    trace: true,
    traceLimit: 50,
    connectInZone: true
  })
];

// Enterprise builds add extra effects here; the open edition has none.
export const extCoreEffects: Type<unknown>[] = [];
