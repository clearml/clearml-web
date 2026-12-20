import {FilterMetadata} from '@common/shared/ui-components/data/table/table.consts';
import {Component, OnInit, OnDestroy} from '@angular/core';
import {
  NestedProjectViewPageComponent,
  ProjectTypeEnum
} from '@common/nested-project-view/nested-project-view-page/nested-project-view-page.component';
import {CircleTypeEnum} from '~/shared/constants/non-common-consts';
import {ReportsPageComponent} from '@common/reports/reports-page/reports-page.component';
import {getAllProjectsPageProjects, resetProjects, setProjectsOrderBy} from '@common/projects/common-projects.actions';
import {setDefaultNestedModeForFeature, setMainPageStatusFilter} from '@common/core/actions/projects.actions';
import {
  selectMainPageStatusFilter,
  selectMainPageTagsFilter,
  selectMainPageTagsFilterMatchMode
} from '@common/core/reducers/projects.reducer';
import {combineLatest, Subscription} from 'rxjs';
import {debounceTime, skip} from 'rxjs/operators';
import {CircleCounterComponent} from '@common/shared/ui-components/indicators/circle-counter/circle-counter.component';
import {PushPipe} from '@ngrx/component';
import {MatButton} from '@angular/material/button';
import {MatIcon} from '@angular/material/icon';
import {decodeFilter, encodeFilters} from '@common/shared/utils/tableParamEncode';
import {setURLParams} from '@common/core/actions/router.actions';
import {ProjectsGetAllResponseSingle} from '~/business-logic/model/projects/projectsGetAllResponseSingle';

@Component({
    selector: 'sm-nested-reports-page',
    templateUrl: './nested-reports-page.component.html',
    styleUrls: ['../../nested-project-view/nested-project-view-page/nested-project-view-page.component.scss'],
  imports: [
    CircleCounterComponent,
    PushPipe,
    MatButton,
    MatIcon,
    NestedProjectViewPageComponent
  ]
})
export class NestedReportsPageComponent extends ReportsPageComponent implements OnInit, OnDestroy {
  protected circleTypeEnum = CircleTypeEnum;
  protected hideMenu = false;
  protected entityType = ProjectTypeEnum.reports;
  private mainPageFilterSub: Subscription;

  protected override get nested() {
    return true;
  }

  override projectCardClicked(data: { hasSubProjects: boolean; id: string; name: string }) {
    if (data.hasSubProjects) {
      this.router.navigate([data.id, 'projects'], {relativeTo: this.route.parent?.parent});
    } else {
      this.router.navigate([data.id, this.entityType], {relativeTo: this.route.parent?.parent});
    }
  }

  protected override getReports() {
    // Override getReports from reports page - we need projects (from common-projects), not reports.
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  protected override getExtraProjects(selectedProjectId: string, selectedProject: ProjectsGetAllResponseSingle): ProjectsGetAllResponseSingle[] {
    return [];
  }


  override orderByChanged(sortByFieldName: string) {
    this.store.dispatch(setProjectsOrderBy({orderBy: sortByFieldName}));
  }

  override loadMore() {
    this.store.dispatch(getAllProjectsPageProjects());
  }

  override toggleNestedView(nested: boolean) {
    this.store.dispatch(setDefaultNestedModeForFeature({feature: this.entityType, isNested: nested}));
    if (!nested) {
      this.router.navigateByUrl(this.entityType);
    }
  }
  override ngOnInit() {
    super.ngOnInit();
    this.store.dispatch(setMainPageStatusFilter({statuses: [], feature: this.entityType}));
    const queryParams = this.route.snapshot.queryParams;
    if (queryParams.filter) {
      const filters = decodeFilter(queryParams.filter);
      if (filters.some(f => f.col === 'status')) {
        const remainingFilters = filters.filter(f => f.col !== 'status');
        const filtersRecord: Record<string, FilterMetadata> = {};
        remainingFilters.forEach(f => {
          filtersRecord[f.col] = {value: f.value, matchMode: f.filterMatchMode} as FilterMetadata;
        });
        this.store.dispatch(setURLParams({filters: filtersRecord, update: true}));
      }
    }
    this.mainPageFilterSub = combineLatest([
      this.store.select(selectMainPageTagsFilter),
      this.store.select(selectMainPageStatusFilter),
      this.store.select(selectMainPageTagsFilterMatchMode)
    ]).pipe(debounceTime(0), skip(1))
      .subscribe(() => {
        this.store.dispatch(resetProjects());
        this.store.dispatch(getAllProjectsPageProjects());
      });
  }

  override ngOnDestroy() {
    super.ngOnDestroy();
    this.mainPageFilterSub.unsubscribe();
  }

}
