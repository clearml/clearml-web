import {Component, computed, input, output} from '@angular/core';
import {MatIcon} from '@angular/material/icon';
import {ResultLineComponent} from '@common/shared/ui-components/panel/result-line/result-line.component';
import {TimeAgoPipe} from '@common/shared/pipes/timeAgo';
import {isAutoscalerQueue} from '@common/workers-and-queues/workers-and-queues.utils';
import {Queue} from '~/business-logic/model/queues/queue';
import {BudgetExceededBadgeComponent} from '@common/shared/components/budget-exceeded-badge/budget-exceeded-badge.component';
import {NearBudgetBadgeComponent} from '@common/shared/components/near-budget-badge/near-budget-badge.component';
import {QueueWithBudgetState} from '@common/experiments/shared/components/select-queue/queue-policy-budget';

@Component({
  selector: 'sm-search-result-queue',
  imports: [
    MatIcon,
    ResultLineComponent,
    TimeAgoPipe,
    BudgetExceededBadgeComponent,
    NearBudgetBadgeComponent,
  ],
  templateUrl: './search-result-queue.component.html',
  styleUrls: ['../search-result-common.component.scss', './search-result-queue.component.scss']
})
export class SearchResultQueueComponent {

  entity = input<Queue & QueueWithBudgetState>()
  statusOptionsLabels = input<Record<string,string>>();
  queueSelected = output<Queue>();

  protected autoscaler = computed(() => isAutoscalerQueue(this.entity()));
  /** Set by the queue drop-downs that know the policy budgets; otherwise only an over-budget queue says so */
  protected budgetState = computed(() =>
    this.entity()?.budget_state ?? (this.entity()?.profile_connection?.budget_exceeded ? 'exceeded' : null));
}
