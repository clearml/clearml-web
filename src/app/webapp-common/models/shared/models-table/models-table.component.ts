import {
  Component,
  OnChanges, viewChild, output, input, computed, signal, effect, Output, EventEmitter
} from '@angular/core';
import {ColHeaderTypeEnum, ISmCol, FilterMetadata} from '@common/shared/ui-components/data/table/table.consts';
import {get} from 'lodash-es';
import {SelectedModel, TableModel} from '../models.model';
import {MODELS_READY_LABELS, MODELS_TABLE_COL_FIELDS} from '../models.const';
import {SmTemplateDirective} from '@common/shared/ui-components/data/table/sm-template.directive';
import {BaseTableView} from '@common/shared/ui-components/data/table/base-table-view';
import {User} from '~/business-logic/model/users/user';
import {selectCompanyTags, selectProjectTags, selectTagsFilterByProject} from '@common/core/reducers/projects.reducer';
import {addTag} from '../../actions/models-menu.actions';
import {TIME_FORMAT_STRING} from '@common/constants';
import {getSysTags} from '../../model.utils';
import {MODELS_TABLE_COLS} from '../../models.consts';
import {
  IOption
} from '@common/shared/ui-components/inputs/select-autocomplete-for-template-forms/select-autocomplete-for-template-forms.component';
import {
  CountAvailableAndIsDisableSelectedFiltered,
  MenuItems,
  selectionDisabledArchive,
  selectionDisabledDelete,
  selectionDisabledMoveTo,
  selectionDisabledPublishModels
} from '@common/shared/entity-page/items.utils';
import {getCustomMetrics, getModelsMetadataValuesForKey, selectAllModels} from '../../actions/models-view.actions';
import {ModelMenuExtendedComponent} from '~/features/models/containers/model-menu-extended/model-menu-extended.component';
import {createFiltersFromStore, uniqueFilterValueAndExcluded} from '@common/shared/utils/tableParamEncode';
import {getRoundedNumber} from '@common/experiments/shared/common-experiments.utils';
import {Project} from '~/business-logic/model/projects/project';
import {computedPrevious} from 'ngxtension/computed-previous';
import {EXPERIMENTS_TABLE_COL_FIELDS} from '~/features/experiments/shared/experiments.const';
import {StatusIconLabelComponent} from '@common/shared/experiment-status-icon-label/status-icon-label.component';
import {TagListComponent} from '@common/shared/ui-components/tags/tag-list/tag-list.component';
import {
  TableFilterSortComponent
} from '@common/shared/ui-components/data/table/table-filter-sort/table-filter-sort.component';
import {
  TableCardFilterComponent
} from '@common/shared/ui-components/data/table/table-card-filter-template/table-card-filter.component';
import {TableCardComponent} from '@common/shared/ui-components/data/table-card/table-card.component';
import {
  MiniTagsListComponent
} from '@common/shared/ui-components/tags/user-tag/mini-tags-list/mini-tags-list.component';
import {
  HyperParamMetricColumnComponent
} from '@common/experiments/shared/components/hyper-param-metric-column/hyper-param-metric-column.component';
import {TableComponent} from '@common/shared/ui-components/data/table/table.component';
import {MatCheckbox} from '@angular/material/checkbox';
import {MatMenu, MatMenuItem, MatMenuTrigger} from '@angular/material/menu';
import {ReactiveFormsModule} from '@angular/forms';
import {FilterPipe} from '@common/shared/pipes/filter.pipe';
import {TooltipDirective} from '@common/shared/ui-components/indicators/tooltip/tooltip.directive';
import {
  ShowTooltipIfEllipsisDirective
} from '@common/shared/ui-components/indicators/tooltip/show-tooltip-if-ellipsis.directive';
import {DatePipe} from '@angular/common';
import {ColGetterPipe} from '@common/shared/pipes/col-getter.pipe';
import {TimeAgoPipe} from '@common/shared/pipes/timeAgo';
import {IsRowSelectedPipe} from '@common/shared/ui-components/data/table/is-rwo-selected.pipe';
import {ClickStopPropagationDirective} from '@common/shared/ui-components/directives/click-stop-propagation.directive';

@Component({
  selector: 'sm-models-table',
  templateUrl: './models-table.component.html',
  styleUrls: ['./models-table.component.scss'],
  imports: [
    TableFilterSortComponent,
    TableCardFilterComponent,
    TableCardComponent,
    StatusIconLabelComponent,
    MiniTagsListComponent,
    HyperParamMetricColumnComponent,
    TableComponent,
    TagListComponent,
    MatCheckbox,
    MatMenu,
    ReactiveFormsModule,
    FilterPipe,
    TooltipDirective,
    ShowTooltipIfEllipsisDirective,
    DatePipe,
    ColGetterPipe,
    IsRowSelectedPipe,
    TimeAgoPipe,
    SmTemplateDirective,
    ClickStopPropagationDirective,
    MatMenuItem,
    MatMenuTrigger,
    ModelMenuExtendedComponent
  ]
})
export class ModelsTableComponent extends BaseTableView implements OnChanges {
  override entitiesKey = 'models';
  override selectedEntitiesKey = 'checkedModels';
  protected readonly modelsTableColFields = MODELS_TABLE_COL_FIELDS;
  protected readonly modelsReadyOptions = Object.entries(MODELS_READY_LABELS).map(([key, val]) => ({label: val, value: key}));
  protected readonly timeFormatString = TIME_FORMAT_STRING;

  public getSysTags = getSysTags;
  public singleRowContext: boolean;

  models = input<SelectedModel[]>();
  noMoreModels = input<boolean>();
  reorderableColumns = input(true);
  tableCols = input<ISmCol[]>();
  enableMultiSelect = input<boolean>();
  onlyPublished = input<boolean>();
  projects = input([] as Project[]);
  checkedModels = input<TableModel[]>([]);
  selectedModelsDisableAvailable = input<Record<string, CountAvailableAndIsDisableSelectedFiltered>>({});
  selectedModel = input<SelectedModel>(null);
  private prevSelectedModel = computedPrevious(this.selectedModel);
  tableFilters = input<Record<string, FilterMetadata>>({});
  searchQuery = input<string>();
  users = input<User[]>([]);
  metadataValuesOptions = input<Record<ISmCol['id'], string[]>>();
  frameworks = input<string[]>([]);
  tags = input<string[]>([]);
  modelsProjectTags = input<string[]>([]);
  columnResizeMode = input('expand' as 'fit' | 'expand');

  @Output() modelsSelectionChanged = new EventEmitter<SelectedModel[]>();
  modelSelectionChanged = output<{
        model: SelectedModel;
        openInfo?: boolean;
        origin: 'row' | 'table';
    }>();
  loadMoreModels = output();
  tagsMenuOpened = output();
  sortedChanged = output<{
        isShift: boolean;
        colId: ISmCol['id'];
    }>();
  columnResized = output<{
        columnId: string;
        widthPx: number;
    }>();
  clearTableFilters = output<Record<string, FilterMetadata>>();
  clearTableFiltersAndSearch = output<Record<string, FilterMetadata>>();
  getCompanyTags = output();

  protected hasActiveFilters = computed(() =>
    Object.keys(this.tableFilters() ?? {}).length > 0 || (this.searchQuery() && this.searchQuery().trim().length > 0)
  );
  protected modelsUpdated = false;

  protected tagsFilterByProject = this.store.selectSignal(selectTagsFilterByProject);
  protected projectTags = this.store.selectSignal(selectProjectTags);
  protected companyTags = this.store.selectSignal(selectCompanyTags);
  contextMenuExtended = viewChild<ModelMenuExtendedComponent>('contextMenuExtended');
  public readonly initialColumns = MODELS_TABLE_COLS;

  protected roundedMetricValues = computed<Record<string, Record<string, boolean>> >(() => {
    const roundedMetricValues: Record<string, Record<string, boolean>> = {};
    this.tableCols()
      ?.filter(tableCol => tableCol.id.startsWith('last_metrics'))
      .forEach(col => this.models()?.forEach(exp => {
          const value = get(exp, col.id);
          roundedMetricValues[col.id] = roundedMetricValues[col.id] || {};
          roundedMetricValues[col.id][exp.id] = value && getRoundedNumber(value) !== value;
        })
      );
    return roundedMetricValues;
  });
  protected contextModel = signal<SelectedModel>(null);
  protected columns = computed(() => this.tableCols()
    .map(col => col.id === MODELS_TABLE_COL_FIELDS.READY ? {...col, hidden: this.onlyPublished()} : col)
    .map(col => {
      if (col.headerType != ColHeaderTypeEnum.checkBox && col.style?.width?.endsWith('px')) {
        const width = parseInt(col.style.width, 10);
        return {...col, style: {...col.style, width: width + 'px'}};
      }
      return col;
    })
  );

  protected singleSelectedModelsDisableAvailable = computed(() => {
    const model = this.selectedModel() ? this.selectedModel() : this.contextModel();
    return {[MenuItems.publish]: selectionDisabledPublishModels([model]),
      [MenuItems.moveTo]: selectionDisabledMoveTo([model]),
      [MenuItems.delete]: selectionDisabledDelete([model]),
      [MenuItems.archive]: selectionDisabledArchive([model])}
  });

  protected filtersValues = computed<Record<string, string[]>>(() => {
    const filters = this.tableFilters();
    const filtersValues = {
      [MODELS_TABLE_COL_FIELDS.FRAMEWORK]: filters?.[MODELS_TABLE_COL_FIELDS.FRAMEWORK]?.value ?? [],
      [MODELS_TABLE_COL_FIELDS.READY]: filters?.[MODELS_TABLE_COL_FIELDS.READY]?.value ?? [],
      [MODELS_TABLE_COL_FIELDS.USER]: get(filters, [MODELS_TABLE_COL_FIELDS.USER, 'value'], []),
      [MODELS_TABLE_COL_FIELDS.TAGS]: filters?.[MODELS_TABLE_COL_FIELDS.TAGS]?.value ?? [],
      [MODELS_TABLE_COL_FIELDS.PROJECT]: get(filters, [MODELS_TABLE_COL_FIELDS.PROJECT, 'value'], []),
    };
    // handle dynamic filters;
    const storeValues = createFiltersFromStore(filters || {}, false);
    return {...filtersValues, ...storeValues} as Record<string, string[]>;
  });
  protected sortByFilterValues = signal<Record<string, string[]>>(this.filtersValues());


  protected filtersOptions = computed(() => ({
    [MODELS_TABLE_COL_FIELDS.FRAMEWORK]: this.sortOptionsList(
      Array.from(new Set(this.frameworks().concat(this.sortByFilterValues()[MODELS_TABLE_COL_FIELDS.FRAMEWORK]))).map(framework =>
        ({
          label: framework ? framework :
            (framework === null ? '(No framework)' : 'Unknown'), value: framework
        })
      ),
      this.filtersValues()[MODELS_TABLE_COL_FIELDS.FRAMEWORK]
    ),
    [MODELS_TABLE_COL_FIELDS.READY]: this.modelsReadyOptions,
    [MODELS_TABLE_COL_FIELDS.USER]: this.sortOptionsList(this.users()?.map(user => ({
      label: user.name ? user.name : 'Unknown User',
      value: user.id,
      tooltip: ''
    })) ?? [], [...this.sortByFilterValues()[MODELS_TABLE_COL_FIELDS.USER], this.currentUserId()]),
    [MODELS_TABLE_COL_FIELDS.TAGS]: this.calcOptionalTagsList(),
    [MODELS_TABLE_COL_FIELDS.PROJECT]: !this.projects() ? null :
      this.sortOptionsList(
        this.projects().map(project => ({
          label: project.name,
          value: project.id,
        })),
        this.sortByFilterValues()[MODELS_TABLE_COL_FIELDS.PROJECT]
      ),
    ...Object.entries(this.metadataValuesOptions() || {}).reduce<Record<string, { label: string; value: string | null }[] | null>>((acc, [id, values]) => {
      acc![id] = values === null ? null : [{
        label: '(No Value)',
        value: null
      }].concat(values.map(value => ({
        label: value,
        value
      })));
      return acc;
    }, {})
  }));

  protected filtersSubValues = computed(() => ({
    [EXPERIMENTS_TABLE_COL_FIELDS.TAGS]: this.tableFilters()?.system_tags?.value ?? [],
  }));

  protected filtersMatch = computed(() => ({
    [EXPERIMENTS_TABLE_COL_FIELDS.TAGS]: this.tableFilters()?.[EXPERIMENTS_TABLE_COL_FIELDS.TAGS]?.matchMode ?? ''
  }), {equal: () => Object.keys(this.tableFilters() ?? {}).length === 0}); //Don't reset match mode when remove all filters);

  constructor() {
    super();

    effect(() => {
      this.models();
      this.modelsUpdated = true;
    });

    effect(() => {
      this.hasActiveFilters();
      this.modelsUpdated = false;
    });

    effect(() => {
      if (this.selectedModel() && this.selectedModel().id !== this.prevSelectedModel()?.id) {
        window.setTimeout(() => this.table()?.focusSelected());
      }
    });
  }

  ngOnChanges() {
    if (this.tableCols()?.length > 0) {
      this.tableCols()[0].hidden = this.enableMultiSelect() === false;
      const statusColumn = this.tableCols().find(col => col.id === 'ready');
      if (statusColumn) {
        statusColumn.filterable = this.enableMultiSelect();
        statusColumn.sortable = this.enableMultiSelect();
      }
    }
  }

  calcOptionalTagsList() {
    const tagsAndActiveFilter = uniqueFilterValueAndExcluded(this.tags(), this.filtersValues()[MODELS_TABLE_COL_FIELDS.TAGS]);
    return this.sortOptionsList(tagsAndActiveFilter.map(tag => ({
        label: tag === null ? '(No tags)' : tag,
        value: tag
      }) as IOption),
      this.sortByFilterValues()[MODELS_TABLE_COL_FIELDS.TAGS]
    );
  }

  onRowSelectionChanged(event: { data: SelectedModel }) {
    this.modelSelectionChanged.emit({model: event.data, origin: 'table'});
  }


  onLoadMoreClicked() {
    this.loadMoreModels.emit();
  }

  onSortChanged(isShift: boolean, colId: ISmCol['id']) {
    this.sortedChanged.emit({isShift, colId});
    this.scrollTableToTop();
  }

  get sortableCols() {
    return this.tableCols()?.filter(col => col.sortable);
  }

  getColName(colId: ISmCol['id']) {
    return this.tableCols()?.find(col => colId === col.id)?.header;
  }

  rowSelectedChanged(change: { value: boolean; event: Event }, model: TableModel) {
    if (change.value) {
      const addList = this.getSelectionRange<TableModel>(change, model);
      this.modelsSelectionChanged.emit([...this.checkedModels(), ...addList]);
    } else {
      const removeList = this.getDeselectionRange(change, model);
      this.modelsSelectionChanged.emit(this.checkedModels().filter((selectedModel) =>
        !removeList.includes(selectedModel.id)));
    }
  }

  selectAll(filtered = false) {
    this.store.dispatch(selectAllModels({filtered}));
  }

  emitSelection(selection: SelectedModel[]) {
    this.modelsSelectionChanged.emit(selection);
  }


  addTag(tag: string) {
    this.store.dispatch(addTag({
      tag,
      models: this.checkedModels().length > 1 ? this.checkedModels() : [this.contextModel()]
    }));
    (this.filtersOptions() as unknown as Record<string, IOption[]>)[MODELS_TABLE_COL_FIELDS.TAGS] = [];
  }

  tableRowClicked({e, data}: { e: Event; data: SelectedModel }) {
    if (this.selectionMode() === 'single') {
      this.modelSelectionChanged.emit({model: data, origin: 'row'});
    }
    if (this.checkedModels().some(exp => exp.id === data.id)) {
      this.openContextMenu({e: e, rowData: data, backdrop: true});
    }
  }

  openContextMenu(data: { e: Event; rowData: SelectedModel; single?: boolean; backdrop?: boolean }) {
    if (!this.modelsSelectionChanged.observed) {
      return;
    }
    this.singleRowContext = !!data?.single;
    this.menuBackdrop = !!data?.backdrop;
    if (!data?.single) {
      this.contextModel.set(this.models().find(model => model.id === data.rowData.id));
      if (!this.checkedModels().map(model => model.id).includes(this.contextModel().id)) {
        this.prevSelected = this.contextModel().id;
        this.emitSelection([this.contextModel()]);
      }
    } else {
      this.contextModel.set(data.rowData);
    }

    const event = data.e as MouseEvent;
    event.preventDefault();
    this.contextMenuExtended()?.contextMenu().openMenu({x: event.clientX, y: event.clientY});
  }

  columnFilterOpened(col: ISmCol) {
    this.sortByFilterValues.set(this.filtersValues());
    if (col.id === MODELS_TABLE_COL_FIELDS.TAGS && !(this.filtersOptions as unknown as Record<string, IOption[]>)[MODELS_TABLE_COL_FIELDS.TAGS]?.length) {
      this.tagsMenuOpened.emit();
    } else if (col.type === 'metadata') {
      this.store.dispatch(getModelsMetadataValuesForKey({col}));
    } else if (col.type === 'hyperparams') {
      this.store.dispatch(getCustomMetrics());
    } else if (col.id === MODELS_TABLE_COL_FIELDS.PROJECT) {
      if (!(this.filtersOptions as unknown as Record<string, IOption[]>)[MODELS_TABLE_COL_FIELDS.PROJECT]?.length) {
        this.filterSearchChanged.emit({colId: col.id, value: {value: ''}});
      }
    }
  }

  columnsWidthChanged({columnId, width}: { columnId: string; width: number }) {
    const colIndex = this.tableCols().findIndex(col => col.id === columnId);
    const delta = width - parseInt(this.tableCols()[colIndex].style.width, 10);
    this.table()?.updateColumnsWidth(columnId, width, delta);
  }
}
