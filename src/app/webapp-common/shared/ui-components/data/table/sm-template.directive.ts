import {Directive, TemplateRef, inject, input} from '@angular/core';

/**
 * Named template slot for `sm-table`, replacing PrimeNG's `pTemplate`.
 *
 * Usage is identical to the directive it replaces, so consumers only change the attribute name:
 *
 * ```html
 * <ng-template smTemplate="body" let-col let-row="rowData"> … </ng-template>
 * ```
 *
 * Recognised names: `body`, `card`, `sort-filter`, `checkbox`, `cardFilter`, `footer`,
 * `rowexpansion`. Anything else falls back to the body slot, matching the previous behaviour.
 *
 * `getType()` mirrors `PrimeTemplate`'s API so the host component's slot-resolution logic is
 * unchanged.
 */
@Directive({
  selector: '[smTemplate]'
})
export class SmTemplateDirective {
  readonly template = inject<TemplateRef<unknown>>(TemplateRef);

  readonly name = input<string>('', {alias: 'smTemplate'});

  getType(): string {
    return this.name();
  }
}
