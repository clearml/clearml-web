import {InjectionToken, makeEnvironmentProviders} from '@angular/core';
import {ActionReducer, provideState, StoreConfig} from '@ngrx/store';
import {provideEffects} from '@ngrx/effects';
import {reducers, WorkersAndQueuesState, WORKERS_AND_QUEUES_STORE_KEY} from '@common/workers-and-queues/reducers/index.reducer';
import {WorkersEffects} from '@common/workers-and-queues/effects/workers.effects';
import {QueuesEffect} from '@common/workers-and-queues/effects/queues.effects';
import {UserPreferences} from '@common/user-preferences';
import {createUserPrefFeatureReducer} from '@common/core/meta-reducers/user-pref-reducer';

// Only the table column widths are user preferences here — everything else in this slice is
// fetched data or per-visit UI state.
export const workersAndQueuesSyncedKeys = [
  'workers.columnsWidth',
  'queues.columnsWidth',
];

export const WORKERS_AND_QUEUES_CONFIG_TOKEN =
  new InjectionToken<StoreConfig<WorkersAndQueuesState>>('WorkersAndQueuesConfigToken');

const getInitState = (userPreferences: UserPreferences) => ({
  metaReducers: [
    (reducer: ActionReducer<WorkersAndQueuesState>) =>
      createUserPrefFeatureReducer(
        WORKERS_AND_QUEUES_STORE_KEY, workersAndQueuesSyncedKeys, ['[WORKERS]', '[Queues]'],
        userPreferences, reducer
      ),
  ]
});

export const workersAndQueuesProviders = makeEnvironmentProviders([
  provideState(WORKERS_AND_QUEUES_STORE_KEY, reducers, WORKERS_AND_QUEUES_CONFIG_TOKEN),
  provideEffects([WorkersEffects, QueuesEffect]),
  {provide: WORKERS_AND_QUEUES_CONFIG_TOKEN, useFactory: getInitState, deps: [UserPreferences]},
]);
