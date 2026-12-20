import {Component, computed, inject, OnDestroy, OnInit} from '@angular/core';
import {ConfigurationService} from '@common/shared/services/configuration.service';
import {pageSize} from '@common/projects/common-projects.consts';
import {ProjectsPageComponent} from '@common/projects/containers/projects-page/projects-page.component';
import {isExample} from '@common/shared/utils/shared-utils';
import {
  addProjectTags,
  setBreadcrumbsOptions,
  setDefaultNestedModeForFeature,
  setSelectedProjectId,
  setTags
} from '@common/core/actions/projects.actions';
import {
  selectDefaultNestedModeForFeature,
  selectMainPageTagsFilter,
  selectMainPageTagsFilterMatchMode,
  selectMainPageUsersFilter
} from '@common/core/reducers/projects.reducer';
import {combineLatest, Observable, Subscription} from 'rxjs';
import {Project} from '~/business-logic/model/projects/project';
import {
  getAllProjectsPageProjects,
  resetProjects,
  showExamplePipelines,
  updateProject
} from '@common/projects/common-projects.actions';
import {ProjectsGetAllResponseSingle} from '~/business-logic/model/projects/projectsGetAllResponseSingle';
import {ProjectsGetAllResponseSingleSubProjects} from '~/business-logic/model/projects/projectsGetAllResponseSingleSubProjects';
import {selectShowPipelineExamples} from '@common/projects/common-projects.reducer';
import {EntityTypeEnum} from '~/shared/constants/non-common-consts';
import {
  PipelinesEmptyStateComponent
} from '@common/pipelines/pipelines-page/pipelines-empty-state/pipelines-empty-state.component';
import {
  RunPipelineControllerDialogComponent,
  RunPipelineResult
} from '@common/pipelines-controller/run-pipeline-controller-dialog/run-pipeline-controller-dialog.component';
import {debounceTime, filter, skip, withLatestFrom} from 'rxjs/operators';
import * as menuActions from '@common/experiments/actions/common-experiments-menu.actions';
import {ProjectTypeEnum} from '@common/nested-project-view/nested-project-view-page/nested-project-view-page.component';
import {ProjectsHeaderComponent} from '@common/projects/dumb/projects-header/projects-header.component';
import {ButtonToggleComponent} from '@common/shared/ui-components/inputs/button-toggle/button-toggle.component';
import {PipelineCardComponent} from '@common/pipelines/pipeline-card/pipeline-card.component';
import {DotsLoadMoreComponent} from '@common/shared/ui-components/indicators/dots-load-more/dots-load-more.component';
import {PushPipe} from '@ngrx/component';
import {MatIconModule} from '@angular/material/icon';
import {MatButton} from '@angular/material/button';
import {FormsModule} from '@angular/forms';

@Component({
  selector: 'sm-pipelines-page',
  templateUrl: './pipelines-page.component.html',
  styleUrls: ['./pipelines-page.component.scss'],
  imports: [
    ProjectsHeaderComponent,
    ButtonToggleComponent,
    PipelineCardComponent,
    DotsLoadMoreComponent,
    MatIconModule,
    PushPipe,
    MatButton,
    FormsModule,
    PipelinesEmptyStateComponent
  ]
})
export class PipelinesPageComponent extends ProjectsPageComponent implements OnInit, OnDestroy {
  private configService = inject(ConfigurationService);

  initPipelineCode = computed(() => `from clearml import PipelineDecorator

@PipelineDecorator.component(cache=True, execution_queue="default")
def step(size: int):
    import numpy as np
    return np.random.random(size=size)

@PipelineDecorator.pipeline(
    name='ingest',
    project='data processing',
    version='0.1'
)
def pipeline_logic(do_stuff: bool):
    if do_stuff:
        return step(size=42)

if __name__ == '__main__':
    # run the pipeline on the current machine, for local debugging
    # for scale-out, comment-out the following line (Make sure a
    # 'services' queue is available and serviced by a ${this.configService.configuration().brandName} agent
    # running either in services mode or through K8S/Autoscaler)
    PipelineDecorator.run_locally()

    pipeline_logic(do_stuff=True)`);

  pageSize = pageSize;
  protected entityType = ProjectTypeEnum.pipelines;
  isExample = isExample;
  public showExamples$: Observable<boolean>;
  private headerUserFocusSub: Subscription;
  private mainPageFilterSub: Subscription;
  public isNested$: Observable<boolean>;

  ngOnInit() {
    this.showExamples$ = this.store.select(selectShowPipelineExamples);
    this.mainPageFilterSub = combineLatest([
      this.store.select(selectMainPageTagsFilter),
      this.store.select(selectMainPageTagsFilterMatchMode),
      this.store.select(selectMainPageUsersFilter),
    ]).pipe(debounceTime(0), skip(1))
      .subscribe(() => {
        this.store.dispatch(resetProjects());
        this.store.dispatch(getAllProjectsPageProjects());
      });

  }

  override ngOnDestroy() {
    super.ngOnDestroy();
    this.subs.unsubscribe();
    this.headerUserFocusSub?.unsubscribe();
    this.mainPageFilterSub.unsubscribe();
    this.store.dispatch(setTags({tags: []}));
  }

  addTag(project: Project, newTag: string) {
    const tags = [...project.tags, newTag];
    this.store.dispatch(updateProject({id: project.id, changes: {tags}}));
    this.store.dispatch(addProjectTags({tags: [newTag], systemTags: []}));
  }

  removeTag(project: Project, deleteTag: string) {
    const tags = project.tags?.filter(tag => tag != deleteTag);
    this.store.dispatch(updateProject({id: project.id, changes: {tags}}));
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  protected override getExtraProjects(selectedProjectId: string, selectedProject: ProjectsGetAllResponseSingle): ProjectsGetAllResponseSingle[] {
    return [];
  }

  public override projectCardClicked(project: ProjectsGetAllResponseSingle) {
    this.router.navigate([project.id, 'tasks'], {relativeTo: this.projectId ? this.route.parent.parent.parent : this.route});
    this.store.dispatch(setSelectedProjectId({projectId: project.id, example: isExample(project)}));
  }

  protected override getName() {
    return EntityTypeEnum.pipeline;
  }

  protected override getDeletePopupEntitiesList() {
    return 'run';
  }

  createPipeline() {
    this.dialog.open<PipelinesEmptyStateComponent, {pipelineCode?: string}>(PipelinesEmptyStateComponent, {
      data: {
        pipelineCode: this.initPipelineCode()
      },
      width: '1248px'
    });

  }

  createExamples() {
    this.store.dispatch(showExamplePipelines());
  }

  runPipeline(project: ProjectsGetAllResponseSingle, createNewPipeline = false) {
    this.dialog.open<RunPipelineControllerDialogComponent, {task: any; createNewPipeline?: boolean; project?: string}, RunPipelineResult>(RunPipelineControllerDialogComponent, {
      panelClass: 'dialog-md',
      data: {task: null, createNewPipeline, project: project.id}
    }).afterClosed()
      .pipe(filter(res => !!res?.confirmed))
      .subscribe((res) => {
        this.store.dispatch(menuActions.startPipeline({
          task: res.task,
          args: res.args,
          queue: res.queue,
          createNewPipeline: res.createNewPipeline,
          new_project_name: res.new_project_name,
          new_pipeline_name: res.new_pipeline_name,
          new_pipeline_version: res.new_pipeline_version,
          existingPipeline: res.existingPipeline
        }));
      });
  }

  clonePipeline(project: ProjectsGetAllResponseSingle) {
    this.runPipeline(project, true);
  }

  override shouldReRoute(selectedProject: ProjectsGetAllResponseSingle, config: string[]) {
    const relevantSubProjects = selectedProject?.sub_projects?.filter((proj: ProjectsGetAllResponseSingleSubProjects) => proj.name.includes('.pipelines'));
    return config[2] === 'projects' && selectedProject.id !== '*' && (relevantSubProjects?.every((subProject: ProjectsGetAllResponseSingleSubProjects) => subProject.name.startsWith(selectedProject.name + '/.')));
  }

  override noProjectsReRoute() {
    return this.router.navigate(['..', 'pipelines'], {relativeTo: this.route});
  }

  toggleNestedView(nested: boolean) {
    this.store.dispatch(setDefaultNestedModeForFeature({feature: 'pipelines', isNested: nested}));

    if (nested) {
      this.router.navigate(['*', 'projects'], {relativeTo: this.route});
    } else {
      this.router.navigateByUrl('pipelines');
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
            name: 'PIPELINES',
            url: defaultNestedModeForFeature['pipelines'] ? 'pipelines/*/projects' : 'pipelines'
          },
          projectsOptions: {
            basePath: 'pipelines',
            filterBaseNameWith: ['.pipelines'],
            compareModule: null,
            showSelectedProject: selectedProject?.id !== '*',
            ...(selectedProject && selectedProject?.id !== '*' && {selectedProjectBreadcrumb: {name: selectedProject?.basename}})
          }
        }
      }));
    }));
  }
}
