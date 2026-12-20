import {Component, inject, OnDestroy, ViewChild} from '@angular/core';
import {environment} from '../../../environments/environment';
import {setAutoRefresh} from '@common/core/actions/layout.actions';
import {EntityTypeEnum} from '~/shared/constants/non-common-consts';
import {combineLatest, Observable, of} from 'rxjs';
import {ISmCol, TableSortOrderEnum, FilterMetadata} from '@common/shared/ui-components/data/table/table.consts';
import {selectCompanyTags} from '@common/core/reducers/projects.reducer';
import {debounceTime, distinctUntilChanged, filter, map, take, withLatestFrom} from 'rxjs/operators';
import {isEqual} from 'lodash-es';
import {Params, RouterOutlet} from '@angular/router';
import {createMetricColumn, decodeColumns, decodeFilter, decodeOrder} from '@common/shared/utils/tableParamEncode';
import {initSearch, resetSearch} from '@common/common-search/common-search.actions';
import {SelectionEvent} from '@common/experiments/dumb/select-metric-for-custom-col/select-metric-for-custom-col.component';
import {BaseEntityPageComponent} from '@common/shared/entity-page/base-entity-page';
import {inferenceServingTab, servingTableCols, SERVING_TABS} from '@common/serving/serving.consts';
import {ServingActions} from '@common/serving/serving.actions';
import {ServingTableComponent} from '@common/serving/serving-table/serving-table.component';
import {servingFeature} from '@common/serving/serving.reducer';
import {selectRouterParams} from '@common/core/reducers/router-reducer';
import {headerActions} from '@common/core/actions/router.actions';
import {EndpointStats} from '~/business-logic/model/serving/endpointStats';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {SplitAreaComponent, SplitComponent} from 'angular-split';
import {ServingHeaderComponent} from '@common/serving/serving-header/serving-header.component';
import {PushPipe} from '@ngrx/component';
import {selectSearchQuery} from '@common/common-search/common-search.reducer';
import {UserPreferences} from '@common/user-preferences';

type EndpointsTableViewMode = 'active' | 'loading';

@Component({
  selector: 'sm-serving',
  templateUrl: './serving.component.html',
  styleUrl: './serving.component.scss',
  imports: [
    ServingTableComponent,
    RouterOutlet,
    SplitAreaComponent,
    SplitComponent,
    ServingHeaderComponent,
    PushPipe,
  ]
})
export class ServingComponent extends BaseEntityPageComponent implements OnDestroy {
  public readonly originalTableColumns = servingTableCols;
  public entityTypeEnum = EntityTypeEnum;
  public override showAllSelectedIsActive$: Observable<boolean> = of(false);
  public firstEndpoint: EndpointStats;
  protected override setSplitSizeAction = ServingActions.setSplitSize;
  protected setTableModeAction = ServingActions.setTableViewMode;
  protected readonly tabType: 'inference' | 'service' = 'inference';
  // private isAppVisible$: Observable<boolean>;

  protected tableSortOrder$: Observable<TableSortOrderEnum>;
  protected modelNamesOptions$ = this.store.select(servingFeature.modelNamesOptions);
  protected inputTypesOptions$ = this.store.select(servingFeature.inputTypesOptions);
  protected preprocessArtifactOptions$ = this.store.select(servingFeature.preprocessArtifactOptions);
  protected override splitSize = this.store.selectSignal(servingFeature.selectSplitSize);
  protected tableSortFields$ = this.store.select(servingFeature.selectTableSortFields);
  protected selectedEndpoint = this.store.selectSignal(servingFeature.selectSelectedEndpoint);
  protected selectedEndpoints = this.store.selectSignal(servingFeature.selectSelectedEndpoints);
  protected tableFilters$ = this.store.select(servingFeature.selectColumnFilters);

  protected tableColsOrder$ = this.store.select(servingFeature.selectColsOrder);
  protected tags$ = this.store.select(servingFeature.selectTags);
  protected companyTags$ = this.store.select(selectCompanyTags);
  protected tableMode$ = this.store.select(servingFeature.selectTableMode);
  protected filteredTableCols$ = this.store.select(servingFeature.selectFilteredTableCols).pipe(
    map(cols => this.mapTableColumns(cols))
  );
  protected searchQuery$ = this.store.select(selectSearchQuery);

  protected tableCols$ = this.filteredTableCols$.pipe(
    distinctUntilChanged(isEqual),
    map(cols => cols.filter((col: ISmCol) => !col.hidden))
  );

  /**
   * Hook for tab-specific column tweaks. The base (Inference) tab uses the shared columns as-is;
   * the gateway (Service) tab overrides this to relabel the model column (DAG-19847).
   */
  protected mapTableColumns(cols: ISmCol[]): ISmCol[] {
    return cols;
  }

  protected endpoints$ = this.store.select(servingFeature.selectCombinedSortedFilteredEndpoints)
    .pipe(filter(endpoints => endpoints !== null));

  /**
   * The raw endpoint lists this container fetches, `null` until their response lands. Used to tell
   * "nothing to show" apart from "not everything is in yet"; the gateway container fetches a single
   * list and overrides this.
   */
  protected get endpointSources$(): Observable<EndpointStats[]>[] {
    return [
      this.store.select(servingFeature.selectEndpoints),
      this.store.select(servingFeature.selectLoadingEndpoints),
    ];
  }

  private userPreferences = inject(UserPreferences);
  // Repo-provided tab set: [inference] in open-webapp (SERVING_TABS default), [inference, service]
  // in the enterprise webapp (overridden in app.routes.ts).
  protected readonly servingTabs = inject(SERVING_TABS);

  @ViewChild('endpointsTable') private table: ServingTableComponent;
  viewMode: EndpointsTableViewMode = this.route.snapshot.url[0].path as EndpointsTableViewMode;

  /**
   * Distinct user-preferences key per tab so the Inference and Service tabs keep independent
   * column order / filter / sort / width preferences (DAG-19835). The gateway container overrides
   * this to persist under its own namespace.
   */
  protected get preferencesKey(): string {
    return 'servingActive';
  }

  protected override get entityType() {
    return EntityTypeEnum.endpoint;
  }

  constructor() {
    super();
    this.hydrateTabPreferences();
    this.fetchEndpoints();
    this.syncAppSearch();
    this.setContextMenu();

    // Leave a detail route that has nothing to show - but only once every endpoint list this
    // container fetches has actually reported. `endpoints$` turns non-null as soon as the FIRST
    // of them lands, so deciding on that emission bounced a deep link to a loading endpoint back
    // to the list whenever the (empty) active-endpoints response happened to arrive first.
    combineLatest(this.endpointSources$)
      .pipe(
        filter(sources => sources.every(source => source !== null)),
        take(1),
        withLatestFrom(this.endpoints$),
        filter(([, endpoints]) => endpoints.length === 0),
      )
      .subscribe (() => {
        this.router.navigate(['..', this.listRouteSegment], {relativeTo: this.route, queryParamsHandling: 'preserve'});
      });
    let prevQueryParams: Params;

    this.route.queryParams
      .pipe(
        takeUntilDestroyed(),
        filter(queryParams => {
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
          const {q, qreg, gq, gqreg, tab, gsfilter, ...queryParamsWithoutSearch} = queryParams;
          const equal = isEqual(queryParamsWithoutSearch, prevQueryParams);
          prevQueryParams = queryParamsWithoutSearch;
          return !equal;
        })
      )
      .subscribe(params => {
        if (Object.keys(params || {}).length === 0) {
          this.emptyUrlInit();
        } else {
          if (params.order) {
            const orders = decodeOrder(params.order);
            this.store.dispatch(ServingActions.setTableSort({orders}));
          }
          if (params.filter != null) {
            const filters = decodeFilter(params.filter);
            this.store.dispatch(ServingActions.setTableFilters({filters}));
          } else {
            if (params.order) {
              this.store.dispatch(ServingActions.setTableFilters({filters: []}));
            }
          }

          if (params.columns) {
            const [, metrics, , , allIds] = decodeColumns(params.columns, this.originalTableColumns);
            const hiddenCols: Record<string, boolean> = {};
            this.originalTableColumns.forEach((tableCol) => {
              if (tableCol.id !== 'selected') {
                hiddenCols[tableCol.id] = !params.columns.includes(tableCol.id);
              }
            });
            this.store.dispatch(ServingActions.setHiddenCols({hiddenCols}));
            this.store.dispatch(ServingActions.setExtraColumns({
              columns: metrics.map(metricCol => createMetricColumn(metricCol, undefined))
            }));
            this.columnsReordered(allIds, false);
          }
        }
      });

    this.selectEndpointFromUrl();
  }

  override ngOnDestroy(): void {
    super.ngOnDestroy();
    this.store.dispatch(ServingActions.resetState());
    this.stopSyncSearch();
  }

  private emptyUrlInit() {
    this.store.dispatch(ServingActions.updateUrlParamsFromState());
    this.shouldOpenDetails = true;
  }

  /**
   * Load this tab's own persisted column preferences into the shared slice (resetting any values
   * left there by the other tab) and keep saving them back under the tab-specific key. Runs before
   * the URL is parsed so `emptyUrlInit` encodes the correct per-tab prefs (DAG-19835).
   */
  private hydrateTabPreferences(): void {
    const saved = (this.userPreferences.isReady() ? this.userPreferences.getPreferences(this.preferencesKey) : null) ?? {};
    this.store.dispatch(ServingActions.setTabPreferences({prefs: saved}));

    combineLatest([
      this.store.select(servingFeature.selectColsOrder),
      this.store.select(servingFeature.selectColumnFilters),
      this.store.select(servingFeature.selectTableSortFields),
      this.store.select(servingFeature.selectColumnsWidth),
    ]).pipe(
      debounceTime(500),
      takeUntilDestroyed(),
    ).subscribe(([colsOrder, columnFilters, tableSortFields, columnsWidth]) => {
      if (this.userPreferences.isReady()) {
        this.userPreferences.setPreferences(this.preferencesKey, {colsOrder, columnFilters, tableSortFields, columnsWidth});
      }
    });
  }

  getSelectedEntities() {
    return this.selectedEndpoints();
  }

  stopSyncSearch() {
    this.store.dispatch(resetSearch());
    this.store.dispatch(ServingActions.resetGlobalFilter());
  }

  syncAppSearch() {
    this.store.dispatch(initSearch({payload: 'Search for endpoints'}));
    // this.sub.add(this.searchQuery$.pipe(skip(1)).subscribe(query => this.store.dispatch(ServingActions.globalFilterChanged(query))));
  }

  selectEndpointFromUrl() {
    combineLatest([
      this.store.select(selectRouterParams).pipe(
        map(params => params?.endpointId),
        distinctUntilChanged()),
      this.endpoints$.pipe(filter(items => items?.length > 0))
    ])
      .pipe(
        takeUntilDestroyed(),
        debounceTime(0),
        withLatestFrom(this.store.select(servingFeature.selectTableMode)),
        map(([[id, endpoints], mode]) => {
          this.firstEndpoint = endpoints?.[0];
          if (!id && this.shouldOpenDetails && this.firstEndpoint && mode === 'info') {
            this.shouldOpenDetails = false;
            this.store.dispatch(ServingActions.servingEndpointSelectionChanged({servingEndpoint: this.firstEndpoint}));
          } else {
            this.store.dispatch(ServingActions.setTableViewMode({mode: id ? 'info' : 'table'}));
          }
          this.shouldOpenDetails = false
          return id ? endpoints?.find((endpoint: EndpointStats) => endpoint.id === id) ?? endpoints[0] : null;
        }),
        distinctUntilChanged(),
        filter(a => !!a)
      )
      .subscribe((endpoint) => {
        this.store.dispatch(ServingActions.setSelectedServingEndpoint({endpoint}));
      });
  }

  endpointSelectionChanged(event: { endpoint: EndpointStats; openInfo?: boolean }) {
    if ((this.minimizedView || event.openInfo) && event.endpoint) {
      this.store.dispatch(ServingActions.servingEndpointSelectionChanged({
        servingEndpoint: event.endpoint
      }));
    }
    if (this.minimizedView && !event.openInfo && !event.endpoint) {
      this.router.navigate(['..', this.listRouteSegment], {relativeTo: this.route, queryParamsHandling: 'merge'});
    }
  }

  endpointsSelectionChanged(endpoints: EndpointStats[]) {
    this.store.dispatch(ServingActions.setSelectedServingEndpoint({endpoint: endpoints[0]}));
  }

  sortedChanged({colId, isShift}: { isShift: boolean; colId: string }) {
    this.store.dispatch(ServingActions.tableSortChanged({colId, isShift}));
  }

  filterChanged({col, value, andFilter}: { col: ISmCol; value: any; andFilter?: boolean }) {

    this.store.dispatch(ServingActions.tableFiltersChanged({
      filters: [{
        col: col.id,
        value,
        filterMatchMode: col.filterMatchMode || andFilter ? 'AND' : undefined
      }],
    }));
  }

  refreshList(isAutorefresh: boolean) {
    this.store.dispatch(ServingActions.refreshEndpoints({hideLoader: isAutorefresh, autoRefresh: isAutorefresh}));
    this.store.dispatch(ServingActions.refreshLoadingEndpoints({hideLoader: isAutorefresh, autoRefresh: isAutorefresh}));
  }

  // Overridable hooks so the gateway endpoints tab can reuse this container while
  // swapping the underlying serving.gateway_* apis and its own route/tab.
  protected fetchEndpoints() {
    this.store.dispatch(ServingActions.fetchServingEndpoints());
    this.store.dispatch(ServingActions.fetchLoadingEndpoints());
  }

  protected getContextMenuActiveLink(): string {
    return inferenceServingTab.link as string;
  }

  protected get listRouteSegment(): string {
    return 'active';
  }

  setAutoRefresh(autoRefresh: boolean) {
    this.store.dispatch(setAutoRefresh({autoRefresh}));
  }

  columnsReordered(cols: string[], updateUrl = true) {
    this.store.dispatch(ServingActions.setColsOrder({cols}));
    if (updateUrl) {
      this.store.dispatch(ServingActions.updateUrlParamsFromState());
    }
  }

  selectedTableColsChanged(col: ISmCol) {
    this.store.dispatch(ServingActions.toggleColHidden({columnId: col.id}));
  }

  columnResized(event: { columnId: string; widthPx: number }) {
    this.store.dispatch(ServingActions.setColumnWidth({...event}));
  }

  refreshTagsList() {
    this.store.dispatch(ServingActions.getTags());
  }

  protected getParamId(params: Params) {
    return params?.endpointId;
  }

  clearTableFiltersHandler(tableFilters: Record<string, FilterMetadata>, others?: Record<string, string>) {
    const filters = Object.keys(tableFilters).map(col => ({col, value: [] as string[]}));
    this.store.dispatch(ServingActions.tableFiltersChanged({filters, others: others || {}}));
  }

  clearTableFiltersAndSearchHandler(tableFilters: Record<string, FilterMetadata>) {
    this.clearTableFiltersHandler(tableFilters, {
      q: null,
    });
  }

  getCustomMetrics() {
    this.store.dispatch(ServingActions.getCustomMetrics());
  }

  removeColFromList(id: string) {
    if (id.startsWith('last_metrics')) {
      this.store.dispatch(ServingActions.removeMetricColumn({id}));
    } else {
      this.store.dispatch(ServingActions.removeColumn({id: id.split('.')[1]}));
    }
  }

  modeChanged(mode: 'table' | 'info') {
    if (mode === 'info') {
      this.store.dispatch(ServingActions.setTableViewMode({mode}));
      if (this.firstEndpoint) {
        this.store.dispatch(ServingActions.servingEndpointSelectionChanged({
          servingEndpoint: this.selectedEndpoints()?.[0] || this.firstEndpoint
        }));
      }
      return Promise.resolve()
    } else {
      return this.closePanel();
    }
  }

  override closePanel(queryParams?: Params) {
    window.setTimeout(() => this.infoDisabled = false);
    this.store.dispatch(this.setTableModeAction({mode: 'table'}));
    return this.router.navigate(this.minimizedView ? [{}] : [], {
      relativeTo: this.route,
      queryParamsHandling: 'merge',
      queryParams
    });
  }

  selectedMetricToShow(event: SelectionEvent) {
    if (!event.valueType) {
      return;
    }
    const variantCol = createMetricColumn({
      metricHash: event.variant.metric_hash,
      variantHash: event.variant.variant_hash,
      valueType: event.valueType,
      metric: event.variant.metric,
      variant: event.variant.variant
    }, this.projectId());
    if (event.addCol) {
      this.store.dispatch(ServingActions.addColumn({col: variantCol}));
    } else {
      this.store.dispatch(ServingActions.removeMetricColumn({id: variantCol.id}));
    }
  }

  downloadTableAsCSV() {
    this.table.table().downloadTableAsCSV(`${environment.brandName} All Endpoints`);
  }

  override onFooterHandler(): void {
    return;
  }
  override afterArchiveChanged() {
    return;
  }

  /**
   * Publish this view's tab bar. `protected` so a container that is hosted inside another feature's
   * tab bar (e.g. the admin dashboard's Endpoints tab) can opt out instead of clobbering it.
   */
  protected setContextMenu() {
    // With a single tab (open-webapp) there is nothing to switch between, so clear the tab bar
    // entirely — reset() nulls the header menu, which renders no MatTabGroup (see the
    // `contextNavbar() !== null` guard in header-navbar-tabs).
    if (this.servingTabs.length > 1) {
      this.store.dispatch(headerActions.setTabs({contextMenu: this.servingTabs, active: this.getContextMenuActiveLink()}));
    } else {
      this.store.dispatch(headerActions.reset());
    }
  }
}
