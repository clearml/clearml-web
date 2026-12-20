import {TestBed} from '@angular/core/testing';
import {ActivatedRoute, Router} from '@angular/router';
import {MockStore, provideMockStore} from '@ngrx/store/testing';
import {BehaviorSubject} from 'rxjs';
import {ExperimentInfoModelComponent} from './experiment-info-model.component';
import {selectExperimentModelInfoData, selectIsExperimentSaving} from '../../reducers';
import {selectIsExperimentEditable, selectSelectedExperiment} from '~/features/experiments/reducers';
import {IExperimentModelInfo} from '../../shared/common-experiment-model.model';

describe('ExperimentInfoModelComponent', () => {
  let store: MockStore;
  let params: BehaviorSubject<{ modelId: string }>;

  const modelInfoOf = (modelId: string, projectId: string): IExperimentModelInfo => ({
    input: [],
    output: [{id: modelId, name: modelId, project: {id: projectId}, task: {id: 'task-of-' + modelId}}],
    artifacts: []
  } as unknown as IExperimentModelInfo);

  const createComponent = () => TestBed.runInInjectionContext(() => new ExperimentInfoModelComponent());

  beforeEach(() => {
    params = new BehaviorSubject({modelId: 'model-a'});

    TestBed.configureTestingModule({
      providers: [
        provideMockStore({
          selectors: [
            {selector: selectExperimentModelInfoData, value: modelInfoOf('model-a', 'project-a')},
            {selector: selectIsExperimentSaving, value: false},
            {selector: selectIsExperimentEditable, value: false},
            {selector: selectSelectedExperiment, value: {id: 'task-a'}}
          ]
        }),
        {provide: Router, useValue: {navigate: (): void => undefined}},
        {provide: ActivatedRoute, useValue: {snapshot: {data: {outputModel: true}}, params}}
      ]
    });
    store = TestBed.inject(MockStore);
  });

  it('resolves the model the route points at', () => {
    const component = createComponent();

    expect(component.model()?.id).toBe('model-a');
    expect(component.modelProjectId()).toBe('project-a');
    expect(component.source().experimentId).toBe('task-of-model-a');
  });

  // The panel used to keep whatever it rendered first: both inputs (route param and model data)
  // arrive asynchronously and neither marked the component for check, so switching tasks left
  // the details empty until an auto refresh or a tab switch re-rendered it.
  it('follows the model data and the route param when the user switches task', () => {
    const component = createComponent();

    store.overrideSelector(selectExperimentModelInfoData, modelInfoOf('model-b', 'project-b'));
    store.refreshState();
    // the URL still carries the previous task's model id until the parent resets the selection
    expect(component.model()).toBeUndefined();

    params.next({modelId: 'model-b'});
    expect(component.model()?.id).toBe('model-b');
    expect(component.modelProjectId()).toBe('project-b');
    expect(component.source().experimentId).toBe('task-of-model-b');
  });

  it('falls back to the all-projects id when the model has no project', () => {
    store.overrideSelector(selectExperimentModelInfoData, {
      input: [], output: [{id: 'model-a'}], artifacts: []
    } as unknown as IExperimentModelInfo);
    store.refreshState();

    expect(createComponent().modelProjectId()).toBe('*');
  });
});
