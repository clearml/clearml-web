import {inject, Injectable} from '@angular/core';
import {calculateQueuesCaption} from '@common/workers-and-queues/workers-and-queues.utils';
import {Actions, createEffect, ofType} from '@ngrx/effects';
import {catchError, filter, map, switchMap} from 'rxjs/operators';
import {of} from 'rxjs';
import {
  getQueuesForEnqueue, setQueuesForEnqueue, getTaskForEnqueue, setTaskForEnqueue, setPolicyBudgetsForEnqueue
} from './select-queue.actions';
import {QUEUE_POLICY_BUDGETS} from './queue-policy-budget';
import {ApiQueuesService} from '~/business-logic/api-services/queues.service';
import {ApiTasksService} from '~/business-logic/api-services/tasks.service';
import {selectQueueFields} from '~/features/experiments/shared/experiments.const';

@Injectable()
export class SelectQueueEffects {
  private actions$ = inject(Actions);
  private apiQueues = inject(ApiQueuesService);
  private tasksApi = inject(ApiTasksService);
  private loadPolicyBudgets = inject(QUEUE_POLICY_BUDGETS, {optional: true});

  getQueuesForEnqueue$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(getQueuesForEnqueue),
      switchMap(() => this.apiQueues.queuesGetAllEx({
        only_fields: selectQueueFields,
        }).pipe(
          map((res) => setQueuesForEnqueue({queues: calculateQueuesCaption(res.queues)}))
        )
      ))
  });

  /**
   * The time budgets of the queues' policies, for users who may see them: the server names the policy of a queue
   * only for admins and members of the policy group, the same users that get the policy budgets
   */
  getPolicyBudgetsForEnqueue$ = createEffect(() => this.actions$.pipe(
    ofType(setQueuesForEnqueue),
    filter(({queues}) => !!this.loadPolicyBudgets && queues?.some(queue => queue.profile_connection?.policy_name)),
    switchMap(() => this.loadPolicyBudgets().pipe(
      // no budget information, the dialog works as before
      catchError(() => of([]))
    )),
    map(budgets => setPolicyBudgetsForEnqueue({budgets: budgets ?? []}))
  ));

  getTaskForEnqueue$ = createEffect(() => this.actions$.pipe(
    ofType(getTaskForEnqueue),
    switchMap(action => this.tasksApi.tasksGetAllEx({
      id: action.taskIds,
      only_fields: ['status', 'script.repository', 'script.entry_point', 'script.diff']
    })),
    map(res => setTaskForEnqueue({tasks: res.tasks}))
  ));
}
