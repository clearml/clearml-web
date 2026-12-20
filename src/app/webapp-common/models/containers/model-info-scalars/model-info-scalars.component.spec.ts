import {ComponentFixture, TestBed} from '@angular/core/testing';
import {MockStore, provideMockStore} from '@ngrx/store/testing';
import {ActivatedRoute, provideRouter} from '@angular/router';
import {EMPTY} from 'rxjs';
import {ApiTasksService} from '~/business-logic/api-services/tasks.service';
import {RefreshService} from '@common/core/services/refresh.service';
import {ReportCodeEmbedService} from '~/shared/services/report-code-embed.service';
import {experimentOutputInitState} from '@common/experiments/reducers/experiment-output.reducer';
import {experimentsViewInitialState} from '@common/experiments/reducers/experiments-view.reducer';
import {initialState as experimentInfoInitialState} from '~/features/experiments/reducers/experiment-info.reducer';
import {GroupByCharts, HistogramCharts} from '@common/experiments/actions/common-experiment-output.actions';

import {ModelInfoScalarsComponent} from './model-info-scalars.component';

const modelId = 'model-1';
const projectId = 'proj-1';

// wall-time x values while xAxisType stays 'iter' - the state that made every clause of the
// x-axis-fit guard false, so a groupBy change used to be dropped instead of re-converting
const wallTimeScalars = {
  'Session :monitor:machine': {
    cpu_0: {name: 'cpu_0', x: [1788183962732], y: [1]},
    cpu_1: {name: 'cpu_1', x: [1788183962732], y: [2]}
  }
} as unknown as HistogramCharts;

const buildState = (groupBy: GroupByCharts, scalars = wallTimeScalars) => ({
  experiments: {
    view: experimentsViewInitialState,
    info: experimentInfoInitialState,
    output: {
      ...experimentOutputInitState,
      settingsList: {[modelId]: {id: modelId, groupBy, xAxisType: 'iter', hiddenMetricsScalar: [] as string[], projectLevel: false}},
      metricsHistogramCharts: scalars
    }
  },
  models: {info: {selectedModel: {id: modelId, project: {id: projectId}}}, view: {}},
  router: {params: {modelId, projectId}},
  rootProjects: {selectedProject: {id: projectId}},
  views: {plotlyReady: false},
  experimentsCompare: {charts: {}}
});

const activatedRouteStub = {
  snapshot: {params: {}, queryParams: {}, data: {}, routeConfig: {data: {}}}
};

describe('ModelInfoScalarsComponent', () => {
  let store: MockStore;

  const configure = (groupBy: GroupByCharts) => {
    TestBed.configureTestingModule({
      imports: [ModelInfoScalarsComponent],
      providers: [
        provideRouter([]),
        provideMockStore({initialState: buildState(groupBy)}),
        {provide: ActivatedRoute, useValue: activatedRouteStub},
        {provide: ApiTasksService, useValue: {}},
        {provide: RefreshService, useValue: {tick: EMPTY}},
        {provide: ReportCodeEmbedService, useValue: {createCode: (): void => undefined}}
      ]
    });
    store = TestBed.inject(MockStore);
  };

  it('should create', () => {
    configure('metric');
    const fixture: ComponentFixture<ModelInfoScalarsComponent> = TestBed.createComponent(ModelInfoScalarsComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance).toBeTruthy();
  });

  // the model view re-declares the scalars guard, so it needs its own coverage
  it('re-converts on groupBy change even when the x-axis type does not fit the data', () => {
    configure('none');
    const component = TestBed.runInInjectionContext(() => new ModelInfoScalarsComponent());
    TestBed.tick();

    // one frame per variant
    expect(component.graphs()['Session :monitor:machine'].length).toBe(2);
    expect(component['appliedGroupBy']()).toBe('none');

    store.setState(buildState('metric'));
    TestBed.tick();

    // one frame per metric - not the stale split frames
    expect(component.graphs()['Session :monitor:machine'].length).toBe(1);
    expect(component['appliedGroupBy']()).toBe('metric');
  });
});
