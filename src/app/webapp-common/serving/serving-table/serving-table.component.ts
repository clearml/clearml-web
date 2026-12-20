import {Component, computed, effect, input, output, signal} from '@angular/core';
import {TIME_FORMAT_STRING} from '@common/constants';
import {SmTemplateDirective} from '@common/shared/ui-components/data/table/sm-template.directive';
import {get, parseInt} from 'lodash-es';
import {getRoundedNumber} from '@common/experiments/shared/common-experiments.utils';
import {ColHeaderTypeEnum, ISmCol, FilterMetadata} from '@common/shared/ui-components/data/table/table.consts';
import {createFiltersFromStore} from '@common/shared/utils/tableParamEncode';
import {BaseTableView} from '@common/shared/ui-components/data/table/base-table-view';
import {ServingActions, servingLoadingTableColFields, servingTableColFields} from '@common/serving/serving.actions';
import {servingTableCols} from '@common/serving/serving.consts';
import {EndpointStats} from '~/business-logic/model/serving/endpointStats';
import { EntityTypeEnum } from '~/shared/constants/non-common-consts';
import {fileSizeConfigCount, fileSizeConfigStorage, FileSizePipe} from '@common/shared/pipes/filesize.pipe';
import {computedPrevious} from 'ngxtension/computed-previous';
import {ServingEmptyStateComponent} from '~/features/serving/empty-state/serving-empty-state.component';
import {TableComponent} from '@common/shared/ui-components/data/table/table.component';
import {
  HyperParamMetricColumnComponent
} from '@common/experiments/shared/components/hyper-param-metric-column/hyper-param-metric-column.component';
import {
  TableFilterSortComponent
} from '@common/shared/ui-components/data/table/table-filter-sort/table-filter-sort.component';
import {
  TableCardFilterComponent
} from '@common/shared/ui-components/data/table/table-card-filter-template/table-card-filter.component';
import {TableCardComponent} from '@common/shared/ui-components/data/table-card/table-card.component';
import {
  ShowTooltipIfEllipsisDirective
} from '@common/shared/ui-components/indicators/tooltip/show-tooltip-if-ellipsis.directive';
import {TooltipDirective} from '@common/shared/ui-components/indicators/tooltip/tooltip.directive';
import {ColGetterPipe} from '@common/shared/pipes/col-getter.pipe';
import {DurationPipe} from '@common/shared/pipes/duration.pipe';
import {IsRowSelectedPipe} from '@common/shared/ui-components/data/table/is-rwo-selected.pipe';
import {FilterPipe} from '@common/shared/pipes/filter.pipe';
import {DecimalPipe} from '@angular/common';

@Component({
  selector: 'sm-serving-table',
  templateUrl: './serving-table.component.html',
  styleUrl: './serving-table.component.scss',
  imports: [
    ServingEmptyStateComponent,
    TableComponent,
    HyperParamMetricColumnComponent,
    TableFilterSortComponent,
    TableCardFilterComponent,
    TableCardComponent,
    SmTemplateDirective,
    ShowTooltipIfEllipsisDirective,
    TooltipDirective,
    FileSizePipe,
    ColGetterPipe,
    DurationPipe,
    IsRowSelectedPipe,
    FilterPipe,
    DecimalPipe,
  ]
})
export class ServingTableComponent extends BaseTableView {
  override entitiesKey = 'endpoints';

  readonly endpointsTableColFields = servingTableColFields;
  readonly endpointsLoadingTableColFields = servingLoadingTableColFields;
  protected readonly EntityTypeEnum = EntityTypeEnum;
  protected readonly fileSizeConfigCount = fileSizeConfigCount;
  protected readonly fileSizeConfigStorage = fileSizeConfigStorage;
  readonly timeFormatString = TIME_FORMAT_STRING;
  protected contextEndpoint = signal<EndpointStats>(null);

  // protected tagsFilterByProject$ = this.store.select(selectTagsFilterByProject);
  // protected projectTags$ = this.store.select(selectProjectTags);
  // protected companyTags$ = this.store.select(selectCompanyTags);

  public filtersMatch: Record<string, string> = {};
  public singleRowContext: boolean;
  protected readonly servingTableColFields = servingTableColFields;
  tabType = input<'inference' | 'service'>('inference');
  endpoints = input<EndpointStats[]>();
  reorderableColumns = input(true);
  tableCols = input<ISmCol[]>();
  enableMultiSelect = input<boolean>();
  modelNames = input<string[]>();
  inputTypes = input<string[]>();
  preprocessArtifact = input<string[]>();
  selectedEndpoints = input<EndpointStats[]>();
  selectedEndpoint = input<EndpointStats>();
  prevSelectedEndpoint = computedPrevious(this.selectedEndpoint);
  tableFilters = input<Record<string, FilterMetadata>>();
  metadataValuesOptions = input<Record<ISmCol['id'], string[]>>();
  searchQuery = input<string>();

  // @Input() set users(users: User[]) {
  //   this.filtersOptions[servingTableColFields.USER] = users.map(user => ({
  //     label: user.name ? user.name : 'Unknown User',
  //     value: user.id
  //   }));
  //   this.sortOptionsList(servingTableColFields.USER);
  // }

  // @Input() set tags(tags) {
  //   const tagsAndActiveFilter = Array.from(new Set(tags.concat(this.filtersValues[servingTableColFields.tags])));
  //   this.filtersOptions[servingTableColFields.tags] = tagsAndActiveFilter.map(tag => ({
  //     label: tag === null ? '(No tags)' : tag,
  //     value: tag
  //   }) as IOption);
  //   this.sortOptionsList(servingTableColFields.tags);
  // }


  endpointsSelectionChanged = output<EndpointStats[]>();
  endpointSelectionChanged = output<{
        endpoint: EndpointStats;
        openInfo?: boolean;
    }>();
  loadMoreEndpoints = output();
  tagsMenuOpened = output();
  sortedChanged = output<{
        isShift: boolean;
        colId: ISmCol['id'];
    }>();
  columnResized = output<{
        columnId: string;
        widthPx: number;
    }>();
  clearAllFilters = output<Record<string, FilterMetadata>>();
  clearTableFiltersAndSearch = output<Record<string, FilterMetadata>>();

  public readonly initialColumns = servingTableCols;
  protected hasActiveFilters = computed(() =>
    Object.keys(this.tableFilters() ?? {}).length > 0 || (this.searchQuery() && this.searchQuery().trim().length > 0)
  );
  protected endpointsUpdated = false;


  protected columns = computed(() => this.tableCols()
    .map(col => {
      if (col.headerType != ColHeaderTypeEnum.checkBox && col.style?.width?.endsWith('px')) {
        const width = parseInt(col.style.width, 10);
        return {...col, style: {...col.style, width: width + 'px'}};
      }
      return col;
    })
  );

  // With no custom order, or once STATUS is part of the saved order, respect the order as-is so the
  // user can freely drag the STATUS column like any other (DAG-19834). Only when STATUS is absent
  // from a non-empty (stale) order — e.g. a colsOrder saved before the column existed — fall back to
  // its natural leading position instead of letting sortCol() push it off-screen to the end (DAG-19836).
  protected effectiveColsOrder = computed(() => {
    const order = this.colsOrder() ?? [];
    const statusId = servingTableColFields.status;
    if (order.length === 0 || order.includes(statusId)) {
      return order;
    }
    return [statusId, ...order];
  });

  protected roundedMetricValues = computed<Record<string, Record<string, boolean>> >(() => {
    const roundedMetricValues: Record<string, Record<string, boolean>> = {};
    this.tableCols()
      ?.filter(tableCol => tableCol.id.startsWith('last_metrics'))
      .forEach(col => this.endpoints()?.forEach(exp => {
          const value = get(exp, col.id);
          roundedMetricValues[col.id] = roundedMetricValues[col.id] || {};
          roundedMetricValues[col.id][exp.id] = value && getRoundedNumber(value) !== value;
        })
      );
    return roundedMetricValues;
  });

  protected filtersValues = computed(() => {
    const filters = this.tableFilters();
    return {
      [servingTableColFields.modelName]: filters?.[servingTableColFields.modelName] ?? null,
      [servingTableColFields.endpointURL]: filters?.[servingTableColFields.endpointURL] ?? null,
      [servingTableColFields.totalRequests]: filters?.[servingTableColFields.totalRequests] ?? null,
      [servingTableColFields.uptime]: filters?.[servingTableColFields.uptime] ?? null,
      [servingTableColFields.rpm]: filters?.[servingTableColFields.rpm] ?? null,
      [servingTableColFields.latency]: filters?.[servingTableColFields.latency] ?? null,
      [servingTableColFields.instances]: filters?.[servingTableColFields.instances] ?? null,
      [servingLoadingTableColFields.inputType]: filters?.[servingLoadingTableColFields.inputType] ?? null,
      [servingLoadingTableColFields.preprocessArtifact]: filters?.[servingLoadingTableColFields.preprocessArtifact] ?? null,
      // [servingTableColFields.tags]: filters?.[servingTableColFields.tags] ?? null,
      ...createFiltersFromStore(filters || {}, false)
    };
  });
  protected sortByFilterValues = signal<Record<string, string[]>>(this.filtersValues() as unknown as Record<string, string[]>);

  protected filtersOptions = computed(() => ({
    [servingTableColFields.modelName]: this.sortOptionsList(
      this.modelNames().map(modelName => ({
        label: modelName,
        value: modelName
      })),
      this.sortByFilterValues()[servingTableColFields.modelName]
    ),
    [servingLoadingTableColFields.inputType]: this.sortOptionsList(
      this.inputTypes().map(inputType => ({
        label: inputType,
        value: inputType
      })),
      this.sortByFilterValues()[servingLoadingTableColFields.inputType]
    ),
    [servingLoadingTableColFields.preprocessArtifact]: this.sortOptionsList(
      this.preprocessArtifact().map(preprocessArtifact => ({
        label: preprocessArtifact,
        value: preprocessArtifact
      })),
      this.sortByFilterValues()[servingLoadingTableColFields.preprocessArtifact]
    ),
    ...Object.entries(this.metadataValuesOptions() || {}).reduce<Record<string, {label: string; value: string | null}[] | null>>((acc, [id, values]) => {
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

  constructor() {
    super();

    effect(() => {
      this.endpoints();
      this.endpointsUpdated = true;
    });

    effect(() => {
      this.hasActiveFilters();
      this.endpointsUpdated = false;
    });

    effect(() => {
      if (this.prevSelectedEndpoint()?.id !== this.selectedEndpoint()?.id) {
        window.setTimeout(() => !this.contextMenuActive() && this.table()?.focusSelected());
      }
    });
  }


  onRowSelectionChanged(event: { data: EndpointStats }) {
    this.endpointSelectionChanged.emit({endpoint: event.data});
  }


  onLoadMoreClicked() {
    this.loadMoreEndpoints.emit();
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

  rowSelectedChanged(change: { field: string; value: boolean; event: Event }, endpoint: EndpointStats) {
    if (change.value) {
      const addList = this.getSelectionRange<EndpointStats>(change, endpoint);
      this.endpointsSelectionChanged.emit([...this.selectedEndpoints(), ...addList]);
    } else {
      const removeList = this.getDeselectionRange(change, endpoint);
      this.endpointsSelectionChanged.emit(this.selectedEndpoints().filter((ServingEndpoint) =>
        !removeList.includes(ServingEndpoint.id)));
    }
  }

  emitSelection(selection: EndpointStats[]) {
    this.endpointsSelectionChanged.emit(selection);
  }


  // addTag(tag: string) {
  //   this.store.dispatch(addTag({
  //     tag,
  //     models: this.selectedEndpoints().length > 1 ? this.selectedEndpoints() : [this.contextEndpoint]
  //   }));
  //   this.filtersOptions[servingTableColFields.TAGS] = [];
  // }

  tableRowClicked(event: { e: Event; data: EndpointStats }) {
    this.endpointsSelectionChanged.emit([event.data]);
    this.endpointSelectionChanged.emit({endpoint: event.data, openInfo: !this.minimizedView()})
  }

  columnFilterOpened(col: ISmCol) {
    this.sortByFilterValues.set(this.filtersValues() as unknown as Record<string, string[]>);
    if (col.type !== 'hyperparams') {
      this.store.dispatch(ServingActions.getCustomMetrics());
    }
  }

  columnsWidthChanged({columnId, width}: { columnId: string; width: number }) {
    const colIndex = this.tableCols().findIndex(col => col.id === columnId);
    const delta = width - parseInt(this.tableCols()[colIndex].style.width, 10);
    this.table()?.updateColumnsWidth(columnId, width, delta);
  }

  openContextMenu(data: { e: Event; rowData: EndpointStats; single?: boolean; backdrop?: boolean }) {
  }
}
