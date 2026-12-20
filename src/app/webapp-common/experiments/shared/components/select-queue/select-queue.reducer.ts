import {createFeature, createReducer, on} from '@ngrx/store';
import {getQueuesForEnqueue, SelectQueue, setPolicyBudgetsForEnqueue, setQueuesForEnqueue, setTaskForEnqueue} from './select-queue.actions';
import {policyBudgetsById, QueuePolicyBudget} from './queue-policy-budget';
import {Task} from '~/business-logic/model/tasks/task';

interface SelectQueueState {
  queues: SelectQueue[];
  tasks: Task[];
  /** Per policy id */
  policyBudgets: Record<string, QueuePolicyBudget>;
}

const selectQueueInitState: SelectQueueState = {
  queues: null,
  tasks: null,
  policyBudgets: {}
};


export const selectQueueFeature = createFeature({
  name: 'selectQueue',
  reducer: createReducer(
    selectQueueInitState,
    // the budgets change as tasks run: read them again on every open of the dialog
    on(getQueuesForEnqueue, (state): SelectQueueState => ({...state, policyBudgets: {}})),
    on(setQueuesForEnqueue, (state, action): SelectQueueState => ({...state, queues: action.queues})),
    on(setTaskForEnqueue, (state, action): SelectQueueState => ({...state, tasks: action.tasks})),
    on(setPolicyBudgetsForEnqueue, (state, action): SelectQueueState =>
      ({...state, policyBudgets: policyBudgetsById(action.budgets)})),
  )
});
