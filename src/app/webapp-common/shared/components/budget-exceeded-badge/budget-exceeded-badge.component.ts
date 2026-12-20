import {Component, input} from '@angular/core';
import {TooltipDirective} from '@common/shared/ui-components/indicators/tooltip/tooltip.directive';

/**
 * "Budget exceeded" chip for a resource policy, or a policy queue, whose time budget is used up
 * for the current period. Enqueueing still works: the tasks wait until the budget resets or is raised
 */
@Component({
  selector: 'sm-budget-exceeded-badge',
  imports: [TooltipDirective],
  template: `<span class="budget-exceeded-badge" data-id="budgetExceededBadge" [smTooltip]="tooltip()">Budget exceeded</span>`,
  styles: `
    :host {
      display: inline-flex;
      flex-shrink: 0;
    }

    .budget-exceeded-badge {
      padding: 2px 6px;
      border-radius: 4px;
      font-size: 11px;
      font-weight: 500;
      line-height: 16px;
      white-space: nowrap;
      color: var(--color-error);
      background-color: color-mix(in srgb, var(--color-error), transparent 86%);
    }
  `
})
export class BudgetExceededBadgeComponent {
  tooltip = input<string>('The resource policy used up its time budget for this period. New tasks wait in the queue until the budget resets or an admin raises it.');
}
