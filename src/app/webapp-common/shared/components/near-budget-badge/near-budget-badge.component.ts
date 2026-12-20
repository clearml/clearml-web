import {Component, input} from '@angular/core';
import {TooltipDirective} from '@common/shared/ui-components/indicators/tooltip/tooltip.directive';

/**
 * "Near budget" chip for a policy queue whose resource policy spent most of its time budget for the current period.
 * The warning step before the "Budget exceeded" chip
 */
@Component({
  selector: 'sm-near-budget-badge',
  imports: [TooltipDirective],
  template: `<span class="near-budget-badge" data-id="nearBudgetBadge" [smTooltip]="tooltip()">Near budget</span>`,
  styles: `
    :host {
      display: inline-flex;
      flex-shrink: 0;
    }

    .near-budget-badge {
      padding: 2px 6px;
      border-radius: 4px;
      font-size: 11px;
      font-weight: 500;
      line-height: 16px;
      white-space: nowrap;
      color: var(--color-warning);
      background-color: color-mix(in srgb, var(--color-warning), transparent 86%);
    }
  `
})
export class NearBudgetBadgeComponent {
  tooltip = input<string>('The resource policy spent most of its time budget for this period. Once it is used up, new tasks wait in the queue until the budget resets or an admin raises it.');
}
