import {FilterMetadata, SortMeta} from '@common/shared/ui-components/data/table/table.consts';
import {ChangeDetectorRef, Component, computed, inject, Input, OnDestroy, OnInit} from '@angular/core';
import {MatFormField, MatOption, MatSelect, MatSelectChange, MatSelectTrigger} from '@angular/material/select';
import {Store} from '@ngrx/store';
import {selectHideIdenticalFields, selectShowGlobalLegend, selectShowMetricValuesChart, selectShowRowExtremes} from '../../reducers';
import {Observable, Subscription} from 'rxjs';
import {
  setExportTable,
  setHideIdenticalFields,
  setShowGlobalLegend,
  setShowMetricValuesChart,
  setShowRowExtremes,
} from '../../actions/compare-header.actions';
import {ActivatedRoute, Router} from '@angular/router';
import {selectRouterParams, selectRouterQueryParams, selectRouterUrl} from '@common/core/reducers/router-reducer';
import {setAutoRefresh} from '@common/core/actions/layout.actions';
import {filter, map} from 'rxjs/operators';
import {MatSlideToggle, MatSlideToggleChange} from '@angular/material/slide-toggle';
import {compareLimitations} from '@common/shared/entity-page/footer-items/compare-footer-item';
import {SelectExperimentsForCompareComponent} from '../../containers/select-experiments-for-compare/select-experiments-for-compare.component';
import {EntityTypeEnum} from '~/shared/constants/non-common-consts';
import {paramsActions} from '@common/experiments-compare/actions/experiments-compare-params.actions';
import {SelectModelComponent} from '@common/select-model/select-model.component';
import {MatDialog} from '@angular/material/dialog';
import {setArchive} from '@common/core/actions/projects.actions';
import {TooltipDirective} from '@common/shared/ui-components/indicators/tooltip/tooltip.directive';
import {RefreshButtonComponent} from '@common/shared/components/refresh-button/refresh-button.component';
import {MatButton, MatIconButton} from '@angular/material/button';
import {NoUnderscorePipe} from '@common/shared/pipes/no-underscore.pipe';
import {TitleCasePipe, UpperCasePipe} from '@angular/common';
import {PushPipe} from '@ngrx/component';
import {MatIconModule} from '@angular/material/icon';
import {refreshIfNeeded} from '@common/experiments-compare/actions/compare-header.actions';
import {RefreshService} from '@common/core/services/refresh.service';
import {injectParams} from 'ngxtension/inject-params';

@Component({
  selector: 'sm-experiment-compare-header',
  templateUrl: './experiment-compare-header.component.html',
  styleUrls: ['./experiment-compare-header.component.scss'],
  imports: [
    MatFormField,
    MatOption,
    MatSelect,
    TooltipDirective,
    RefreshButtonComponent,
    MatSlideToggle,
    MatIconModule,
    MatButton,
    MatIconButton,
    NoUnderscorePipe,
    UpperCasePipe,
    PushPipe,
    TitleCasePipe,
    MatSelectTrigger
  ]
})
export class ExperimentCompareHeaderComponent implements OnInit, OnDestroy {

  private store = inject(Store);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);
  private refresh = inject(RefreshService);
  private dialog = inject(MatDialog);

  viewModeToIcon: Record<string, string> = {
    graph: 'al-ico-charts-view',
    scatter: 'al-ico-scatter-view',
  };

  private routerSubscription: Subscription;
  public selectHideIdenticalFields$: Observable<boolean>;
  public selectShowRowExtremes$: Observable<boolean>;
  public selectShowMetricValuesChart$: Observable<boolean>;

  public viewMode: string;
  public currentPage: string;
  public compareLimitations = compareLimitations;
  public queryParamsViewMode$: Observable<string>;
  private autoRefreshSub: Subscription;
  private showMenuSub: Subscription;
  private selectedIds: string;
  private savedFilters: Record<string, FilterMetadata>;
  private savedSort: Record<string, SortMeta>;
  protected globalLegend = this.store.selectSignal(selectShowGlobalLegend);

  @Input() entityType: EntityTypeEnum;

  routerParamsIds = injectParams('ids');
  allowAddExperiment = computed(() => this.routerParamsIds()?.split(',').length < compareLimitations);


  constructor(
  ) {
    this.selectHideIdenticalFields$ = this.store.select(selectHideIdenticalFields);
    this.selectShowRowExtremes$ = this.store.select(selectShowRowExtremes);
    this.selectShowMetricValuesChart$ = this.store.select(selectShowMetricValuesChart);
    this.queryParamsViewMode$ = this.store.select(selectRouterQueryParams)
      .pipe(map(params => params[this.currentPage]));
    this.routerSubscription = this.store.select(selectRouterParams).subscribe((params) => {
      this.selectedIds = params?.ids;
    });
  }

  ngOnInit() {
    this.store.dispatch(setArchive({archive: false}));

    this.autoRefreshSub = this.refresh.tick
      .pipe(filter(auto => auto === null))
      .subscribe(() => this.store.dispatch(refreshIfNeeded({payload: true, autoRefresh: true, entityType: this.entityType})));

    this.routerSubscription = this.store.select(selectRouterUrl).subscribe(() => {
      const currentPage = this.route?.snapshot?.firstChild?.url?.[0]?.path;
      const viewMode = this.route?.snapshot?.firstChild?.url?.[1]?.path;
      if (currentPage && viewMode && (currentPage !== this.currentPage || viewMode !== this.viewMode)) {
        this.store.dispatch(paramsActions.setView({primary: currentPage, secondary: viewMode}));
      }
      this.currentPage = currentPage;
      this.viewMode = viewMode;
      this.cdr.detectChanges();
    });

  }

  ngOnDestroy(): void {
    this.routerSubscription.unsubscribe();
    this.autoRefreshSub.unsubscribe();
    this.showMenuSub?.unsubscribe();
  }

  changeView(event: MatSelectChange) {
    const page = event.value.replace(/.*_/, '');
    this.router.navigate([`./${this.currentPage}/${page}`], {
      relativeTo: this.route,
      queryParams: {params: undefined},
      queryParamsHandling: 'merge'
    });
  }

  openAddExperimentSearch() {
    if (this.entityType === EntityTypeEnum.model) {
      const selectedIds = this.selectedIds?.split(',') ?? [];
      this.dialog.open(SelectModelComponent, {
        data: {
          selectionMode: 'multiple',
          selectedModels: selectedIds,
          header: 'Select compared model'
        },
        panelClass: 'full-screen',
      }).afterClosed().pipe(filter(ids => !!ids)).subscribe(ids => this.updateUrl(ids));
    } else {
      this.dialog.open(SelectExperimentsForCompareComponent, {
        data: {
          entityType: this.entityType,
          filters: this.savedFilters,
          sort: this.savedSort
        },
        panelClass: 'full-screen'
      }).afterClosed().subscribe(result => {
        if (result) {
          this.savedFilters = result.filters;
          this.savedSort = result.sortFields;
          if(result.ids?.length > 0) {
            this.updateUrl(result.ids);
          }
        }
      });
    }
  }

  updateUrl(ids: string[]) {
    this.router.navigate(
      [{ids}, ...this.route.firstChild?.snapshot.url.map(segment => segment.path)],
      {
        queryParamsHandling: 'preserve',
        relativeTo: this.route,
      });
  }

  hideIdenticalFieldsToggled(event: MatSlideToggleChange) {
    this.store.dispatch(setHideIdenticalFields({payload: event.checked}));
  }

  showExtremesToggled(event: MatSlideToggleChange) {
    this.store.dispatch(setShowRowExtremes({payload: event.checked}));
  }

  showValuesChartToggled(event: MatSlideToggleChange) {
    this.store.dispatch(setShowMetricValuesChart({payload: event.checked}));
  }

  setAutoRefresh($event: boolean) {
    this.store.dispatch(setAutoRefresh({autoRefresh: $event}));
  }

  exportCSV() {
    this.store.dispatch(setExportTable({export: true}));
  }

  showGlobalLegend() {
    this.store.dispatch(setShowGlobalLegend());

  }
}
