import {Component, inject, OnDestroy, OnInit,} from '@angular/core';
import {Params} from '@angular/router';
import {ReportDialogComponent} from '../report-dialog/report-dialog.component';
import {
  addReportsTags,
  archiveReport,
  createReport,
  deleteReport,
  getReports,
  getReportsTags,
  moveReport,
  resetReports,
  restoreReport,
  setArchive,
  setReportsOrderBy,
  setReportsSearchQuery,
  updateReport
} from '../reports.actions';
import {
  selectArchiveView,
  selectNoMoreReports,
  selectReports,
  selectReportsOrderBy,
  selectReportsQueryString,
  selectReportsSortOrder,
  selectReportsTags
} from '../reports.reducer';
import {combineLatest, take} from 'rxjs';
import {IReport} from '../reports.consts';
import {addMessage} from '../../core/actions/layout.actions';
import {MESSAGES_SEVERITY} from '../../constants';
import {
  selectDefaultNestedModeForFeature,
  selectMainPageStatusFilter,
  selectMainPageTagsFilter,
  selectMainPageTagsFilterMatchMode,
  selectMainPageUsersFilter
} from '../../core/reducers/projects.reducer';
import {debounceTime, filter, map, tap, withLatestFrom} from 'rxjs/operators';
import {
  setBreadcrumbsOptions,
  setDefaultNestedModeForFeature,
} from '@common/core/actions/projects.actions';
import {isEqual} from 'lodash-es';
import {ClipboardService} from 'ngx-clipboard';
import {selectRouterParams} from '@common/core/reducers/router-reducer';
import {ProjectsPageComponent} from '@common/projects/containers/projects-page/projects-page.component';
import {EntityTypeEnum} from '~/shared/constants/non-common-consts';
import {Project} from '~/business-logic/model/projects/project';
import {selectCurrentUser, selectShowOnlyUserWork} from '@common/core/reducers/users-reducer';
import {ReportsListComponent} from '@common/reports/reports-list/reports-list.component';
import {ReportsHeaderComponent} from '@common/reports/reports-filters/reports-header.component';
import {PushPipe} from '@ngrx/component';
import {convertFiltersToRecord, decodeFilter, encodeFilters} from '@common/shared/utils/tableParamEncode';

@Component({
  selector: 'sm-reports-page',
  templateUrl: './reports-page.component.html',
  styleUrls: ['./reports-page.component.scss'],
  imports: [
    ReportsListComponent,
    ReportsHeaderComponent,
    PushPipe
  ]
})
export class ReportsPageComponent extends ProjectsPageComponent implements OnInit, OnDestroy {
  private _clipboardService = inject(ClipboardService);

  protected reports$ = this.store.select(selectReports);
  protected reportsTags$ = this.store.select(selectReportsTags);
  protected archive$ = this.store.select(selectArchiveView);
  protected noMoreReports$ = this.store.select(selectNoMoreReports);
  protected reportsOrderBy$ = this.store.select(selectReportsOrderBy);
  protected reportsSortOrder$ = this.store.select(selectReportsSortOrder);
  protected prevQueryParams: Params;

  protected get nested() {
    return false;
  }

  constructor() {
    super();
    this.selectedProjectId$ = this.store.select(selectRouterParams).pipe(map((params: Params) => params?.projectId));
  }

  public openCreateReportDialog(projectId: string) {
    this.dialog.open(ReportDialogComponent, {
      data: {defaultProjectId: projectId},
      panelClass: 'dialog-md',
    })
      .afterClosed()
      .subscribe(report => {
        if (report) {
          this.store.dispatch(createReport({reportsCreateRequest: report}));
        }
      });
  }
  override getProjectsTags() {
    this.store.dispatch(getReportsTags());
  }

  override ngOnDestroy(): void {
    super.ngOnDestroy();
    this.subs.unsubscribe();
    this.store.dispatch(setArchive({archive: false}));
    this.store.dispatch(resetReports());
  }

  ngOnInit(): void {
    this.subs.add(combineLatest([
        this.store.select(selectCurrentUser),
        this.store.select(selectMainPageTagsFilter),
        this.store.select(selectMainPageStatusFilter),
        this.store.select(selectMainPageTagsFilterMatchMode),
        this.store.select(selectShowOnlyUserWork),
        this.store.select(selectMainPageUsersFilter),
        this.store.select(selectReportsQueryString),
        this.route.queryParams
          .pipe(
            map(params => {
              // eslint-disable-next-line @typescript-eslint/no-unused-vars
              const {q, qreg, gq, gqreg, tab, gsfilter, ...filteredQueryParams} = params;
              return filteredQueryParams;
            }),
            filter(params => !isEqual(params, this.prevQueryParams)),
            tap((params) => {
              if (params?.archive !== this.prevQueryParams?.archive) {
                this.store.dispatch(setArchive({archive: params?.archive}));
              }
              this.prevQueryParams = params;
            })
          )
      ])
        .pipe(
          filter(([user]) => !!user),
          debounceTime(100),
        )
        .subscribe(() => {
          this.getReports();
        })
    );

    this.subs.add(this.searchQuery$.subscribe((searchQ) => {
      this.store.dispatch(setReportsSearchQuery(searchQ));
    }));
  }

  protected getReports() {
    this.store.dispatch(getReports());
  }

  reportSelected(report: IReport) {
    this.router.navigate(['reports', (report.project as Project)?.id ?? '*', report.id], {queryParamsHandling: 'merge'});
  }

  toggleArchive(archive: boolean) {
    this.router.navigate(['.'], {
      relativeTo: this.route,
      queryParams: {archive: archive || null},
      queryParamsHandling: 'merge'
    });
  }

  reportCardUpdateName($event: { name: string; report: IReport }) {
    this.store.dispatch(updateReport({id: $event.report.id, changes: {name: $event.name}}));
  }

  moveTo(report: IReport) {
    this.store.dispatch(moveReport({report}));
  }

  share(report: IReport) {
    this._clipboardService.copyResponse$
      .pipe(take(1))
      .subscribe(() => this.store.dispatch(addMessage(MESSAGES_SEVERITY.SUCCESS, 'Report link copied to clipboard'))
      );
    this._clipboardService.copy(`${window.location.origin}/reports/${report.project.id}/${report.id}`);
  }

  addTag($event: { report: IReport; tag: string }) {
    const tags = [...$event.report.tags, $event.tag];
    tags.sort();
    this.store.dispatch(updateReport({id: $event.report.id, changes: {tags}}));
    this.store.dispatch(addReportsTags({tags: [$event.tag]}));
  }

  removeTag($event: { report: IReport; tag: string }) {
    this.store.dispatch(updateReport({
      id: $event.report.id,
      changes: {tags: $event.report.tags.filter(tag => tag !== $event.tag)}
    }));
  }

  override loadMore() {
    this.store.dispatch(getReports(true));
  }

  moveToArchive($event: { report: IReport; archive: boolean }) {
    if ($event.archive) {
      this.store.dispatch(archiveReport({report: $event.report, skipUndo: false}));
    } else {
      this.store.dispatch(restoreReport({report: $event.report, skipUndo: false}));
    }
  }

  override orderByChanged(sortByFieldName: string) {
    this.store.dispatch(setReportsOrderBy({orderBy: sortByFieldName}));
  }

  delete(report: IReport) {
    this.store.dispatch(deleteReport({report}));
  }

  toggleNestedView(nested: boolean) {
    this.store.dispatch(setDefaultNestedModeForFeature({feature: 'reports', isNested: nested}));
    if (nested) {
      let filter = null;
      const currentFilter = this.route.snapshot.queryParams.filter;
      if (currentFilter) {
        const filters = decodeFilter(currentFilter);
        const remainingFilters = filters.filter(f => f.col !== 'status');
        if (remainingFilters.length > 0) {
          filter = encodeFilters(convertFiltersToRecord(remainingFilters));
        }
      }
      const projectId = this.route.snapshot.params.projectId || this.route.snapshot.parent?.params.projectId || '*';
      this.router.navigate(['reports', projectId, 'projects'], {queryParams: {filter}, queryParamsHandling: 'merge'});
    } else {
      this.router.navigate(['reports'], {queryParamsHandling: 'merge'});
    }
  }

  override setupBreadcrumbsOptions() {
    this.subs.add(this.selectedProject$.pipe(
      withLatestFrom(this.store.select(selectDefaultNestedModeForFeature))
    ).subscribe(([selectedProject, defaultNestedModeForFeature]) => {
      this.store.dispatch(setBreadcrumbsOptions({
        breadcrumbOptions: {
          showProjects: !!selectedProject,
          featureBreadcrumb: {
            name: 'REPORTS',
            url: defaultNestedModeForFeature['reports'] ? 'reports/*/projects' : 'reports',
            linkLast: !this.nested && selectedProject?.id === '*',
            queryParamsHandling: 'merge'
          },
          projectsOptions: {
            basePath: 'reports',
            filterBaseNameWith: ['.reports'],
            compareModule: null,
            showSelectedProject: true,
            queryParamsHandling: 'merge',
            ...(selectedProject && selectedProject?.id !== '*' && {selectedProjectBreadcrumb: {name: selectedProject?.basename}})
          }
        }
      }));
    }));
  }

  protected override getName() {
    return EntityTypeEnum.report;
  }
}
