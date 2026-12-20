import {FilterMetadata} from '@common/shared/ui-components/data/table/table.consts';
import {
  Component,
  input,
  output,
} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {CommonModule} from '@angular/common';
import {ModelsViewModesEnum} from '../../models.consts';
import {SearchComponent} from '@common/shared/ui-components/inputs/search/search.component';
import {MatSlideToggleModule} from '@angular/material/slide-toggle';
import {
  ClearFiltersButtonComponent
} from '@common/shared/components/clear-filters-button/clear-filters-button.component';

@Component({
  selector: 'sm-select-model-header',
  templateUrl: './select-model-header.component.html',
  styleUrls: ['./select-model-header.component.scss'],
  imports: [
    FormsModule,
    CommonModule,
    SearchComponent,
    MatSlideToggleModule,
    ClearFiltersButtonComponent,
  ],
})
export class SelectModelHeaderComponent {

  searchValue = input<string>();
  isArchived = input<boolean>();
  hideArchiveToggle = input<boolean>();
  hideCreateNewButton = input<boolean>();
  viewMode = input<ModelsViewModesEnum>();
  searchActive = input<boolean>();
  tableFilters = input<Record<string, FilterMetadata>>();
  isShowArchived = input<boolean>();

  searchValueChanged   = output<string>();
  isArchivedChanged    = output<boolean>();
  isAllProjectsChanged = output<boolean>();
  viewModeChanged      = output<ModelsViewModesEnum>();
  addModelClicked      = output<void>();
  clearFilters         = output<void>();

  onSearchValueChanged(value: string) {
    this.searchValueChanged.emit(value);
  }

  onIsArchivedChanged(value: boolean) {
    this.isArchivedChanged.emit(value);
  }

  onAllProjectsChanged(value: boolean) {
    this.isAllProjectsChanged.emit(value);
  }

  onAddModelClicked() {
    this.addModelClicked.emit();
  }

  onSearchFocusOut() {
  }
}
