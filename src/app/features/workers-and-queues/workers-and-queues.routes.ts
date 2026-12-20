import {Routes} from '@angular/router';
import {provideState} from '@ngrx/store';
import {provideEffects} from '@ngrx/effects';
import {WorkersAndQueuesResolver} from '~/shared/resolvers/workers-and-queues.resolver';
import {CrumbTypeEnum} from '@common/layout/breadcrumbs/breadcrumbs.component';
import {resetContextMenuGuard} from '@common/shared/guards/resetContextMenuGuard.guard';
import {reducers} from '@common/workers-and-queues/reducers/index.reducer';
import {WorkersEffects} from '@common/workers-and-queues/effects/workers.effects';
import {QueuesEffect} from '@common/workers-and-queues/effects/queues.effects';
import {queueCreateDialogProviders} from '@common/shared/queue-create-dialog/queue-create-dialog.providers';
import {selectQueueProviders} from '@common/experiments/shared/components/select-queue/select-queue.providers';

const wQBreadcrumb = [[{
  name: 'WORKERS AND QUEUES',
  type: CrumbTypeEnum.Feature
}]];

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('~/features/workers-and-queues/orchestration.component').then(c => c.OrchestrationComponent),
    canDeactivate: [resetContextMenuGuard],
    resolve: {
      queuesManager: WorkersAndQueuesResolver
    },
    providers: [
      // Feature-specific state/effects
      provideState('workersAndQueues', reducers),
      provideEffects([WorkersEffects, QueuesEffect])
    ],
    children: [
      {path: '', redirectTo: 'workers', pathMatch: 'full'},
      {
        path: 'workers',
        loadComponent: () => import('@common/workers-and-queues/containers/workers/workers.component').then(c => c.WorkersComponent),
        data: {staticBreadcrumb: wQBreadcrumb}
      },
      {
        path: 'queues',
        loadComponent: () => import('@common/workers-and-queues/containers/queues/queues.component').then(c => c.QueuesComponent),
        // New/rename queue dialog and "move to another queue" dialog keep their own store slices
        providers: [
          ...queueCreateDialogProviders,
          ...selectQueueProviders
        ],
        data: {staticBreadcrumb: wQBreadcrumb, queuesManager: true}
      },
    ]
  }
];
