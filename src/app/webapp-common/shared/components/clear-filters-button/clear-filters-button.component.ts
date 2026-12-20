import {Component, computed, input, output} from '@angular/core';
import {TooltipDirective} from '@common/shared/ui-components/indicators/tooltip/tooltip.directive';
import {MatIconButton} from '@angular/material/button';

@Component({
    selector: 'sm-clear-filters-button',
    templateUrl: `./clear-filters-button.component.html`,
    styleUrls: ['./clear-filters-button.component.scss'],
    imports: [
        TooltipDirective,
        MatIconButton,
    ]
})
export class ClearFiltersButtonComponent {
  tableFilters = input();
  searchQuery = input<string>();
  clearTableFilters = output();
  protected isTableFiltered = computed(() => {
    const hasFilters = Object.values(this.tableFilters() ?? {}).some(({value}) => value?.length > 0);
    const hasSearch = !!(this.searchQuery() && this.searchQuery().trim().length > 0);
    return hasFilters || hasSearch;
  });
}
