import {Component, computed, inject, viewChild} from '@angular/core';
import {Store} from '@ngrx/store';
import {selectExperimentModelInfoData, selectIsExperimentSaving} from '../../reducers';
import {IModelInfoSource} from '../../shared/common-experiment-model.model';
import {Model} from '~/business-logic/model/models/model';
import {Observable} from 'rxjs';
import {selectIsExperimentEditable, selectSelectedExperiment} from '~/features/experiments/reducers';
import * as commonInfoActions from '../../actions/common-experiments-info.actions';
import {activateEdit, cancelExperimentEdit, deactivateEdit} from '../../actions/common-experiments-info.actions';
import {ExperimentModelsFormViewComponent} from '../../dumb/experiment-models-form-view/experiment-models-form-view.component';
import {getModelDesign} from '@common/tasks/tasks.utils';
import {distinctUntilChanged, filter, map} from 'rxjs/operators';
import {ActivatedRoute, Router} from '@angular/router';
import {addMessage} from '@common/core/actions/layout.actions';
import {toSignal} from '@angular/core/rxjs-interop';
import {EditableSectionComponent} from '@common/shared/ui-components/panel/editable-section/editable-section.component';
import {ScrollTextareaComponent} from '@common/shared/components/scroll-textarea/scroll-textarea.component';
import {NgTemplateOutlet} from '@angular/common';
import {PushPipe} from '@ngrx/component';
import {SectionHeaderComponent} from '@common/shared/components/section-header/section-header.component';


@Component({
  selector: 'sm-experiment-info-model',
  templateUrl: './experiment-info-model.component.html',
  styleUrls: ['./experiment-info-model.component.scss'],
  imports: [
    EditableSectionComponent,
    ScrollTextareaComponent,
    NgTemplateOutlet,
    PushPipe,
    ExperimentModelsFormViewComponent,
    SectionHeaderComponent
  ]
})
export class ExperimentInfoModelComponent {
  private store = inject(Store);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  public editable$ = this.store.select(selectIsExperimentEditable);
  public saving$ = this.store.select(selectIsExperimentSaving);
  public selectedExperiment$ = this.store.select(selectSelectedExperiment);
  public modelLabels$: Observable<Model['labels']>;

  // input-model and output-model are separate route configs, so the flag never changes for a
  // given component instance.
  public outputMode = !!this.route.snapshot.data?.outputModel;

  // Derived as signals rather than assigned from a subscription: the route param and the model
  // data both change when the user switches to another task, and neither one marks this
  // (OnPush) component for check, so the panel used to keep rendering the previous state until
  // something else - an auto refresh, or leaving and re-entering the tab - happened to do it.
  private modelInfo = this.store.selectSignal(selectExperimentModelInfoData);
  private modelId = toSignal(this.route.params.pipe(
    map(params => params?.modelId as string),
    filter(modelId => !!modelId),
    distinctUntilChanged()
  ));
  private models = computed(() => this.outputMode ? this.modelInfo()?.output : this.modelInfo()?.input);

  public model = computed(() => this.models()?.find(model => model.id === this.modelId()));
  public source = computed<IModelInfoSource>(() => ({
    experimentId: this.model()?.task?.id,
    projectId: this.model()?.task?.project?.id,
    experimentName: this.model()?.task?.name
  }));
  public modelProjectId = computed(() => this.model()?.project?.id || '*');
  public inputDesign = computed(() => {
    const design = getModelDesign(this.model()?.design);
    return (design.value === undefined || design.key === undefined && Object.keys(design.value).length === 0) ? null : design.value;
  });

  private experimentModelForm = viewChild(ExperimentModelsFormViewComponent);

  onModelSelected(selectedModelId: string) {
    const models = this.models() ?? [];
    const modelId = this.modelId();
    const modelFoundIndex = models.findIndex(model => model.id === modelId);
    if (models.map(m => m.id).includes(selectedModelId)) {
      this.store.dispatch(addMessage('warn', 'Selected model is already an input-model'));
    } else {
      let newModels: { model: string; name: string }[];
      if (modelFoundIndex >= 0) {
        newModels = models.map(model => model.id !== modelId ?
          {model: model.id, name: model.taskName} :
          {model: selectedModelId, name: model.taskName}
        ).filter(model => model.model);
      } else {
        newModels = [
          ...models.map(model => ({model: model.id, name: model.taskName})),
          {model: selectedModelId, name: 'Input Model'}
        ];
      }
      this.store.dispatch(commonInfoActions.saveExperimentSection({models: {input: newModels as any}}));
      this.router.navigate([{modelId: selectedModelId || ''}], {relativeTo: this.route, replaceUrl: true, queryParamsHandling:'preserve'});
    }
  }

  cancelModelChange() {
    this.store.dispatch(deactivateEdit());
    this.store.dispatch(cancelExperimentEdit());
  }

  activateEditChanged() {
    this.store.dispatch(activateEdit('model'));
    if (!this.model()?.id) {
      this.experimentModelForm().chooseModel();
    }
  }
}
