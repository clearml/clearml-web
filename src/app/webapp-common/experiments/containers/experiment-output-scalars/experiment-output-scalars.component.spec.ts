import {TestBed} from '@angular/core/testing';
import {provideMockStore, MockStore} from '@ngrx/store/testing';
import {provideRouter} from '@angular/router';
import {EMPTY} from 'rxjs';
import {RefreshService} from '@common/core/services/refresh.service';
import {ReportCodeEmbedService} from '~/shared/services/report-code-embed.service';
import {experimentOutputInitState} from '@common/experiments/reducers/experiment-output.reducer';
import {experimentsViewInitialState} from '@common/experiments/reducers/experiments-view.reducer';
import {initialState as experimentInfoInitialState} from '~/features/experiments/reducers/experiment-info.reducer';
import {GroupByCharts} from '@common/experiments/actions/common-experiment-output.actions';
import {HistogramCharts} from '@common/experiments/actions/common-experiment-output.actions';
import {ExperimentOutputScalarsComponent} from './experiment-output-scalars.component';

const taskId = 'task-1';
const projectId = 'proj-1';

// wall-time x values while xAxisType stays 'iter' - the state that made every clause of the
// x-axis-fit guard false, so a groupBy change used to be dropped instead of re-converting
const wallTimeScalars = {
  'Session :monitor:machine': {
    cpu_0: {name: 'cpu_0', x: [1788183962732], y: [1]},
    cpu_1: {name: 'cpu_1', x: [1788183962732], y: [2]}
  },
  Latency: {
    p50: {name: 'p50', x: [1788183962732], y: [3]},
    p99: {name: 'p99', x: [1788183962732], y: [4]}
  }
} as unknown as HistogramCharts;

const buildState = (groupBy: GroupByCharts, scalars = wallTimeScalars) => ({
  experiments: {
    view: experimentsViewInitialState,
    info: {...experimentInfoInitialState, selectedExperiment: {id: taskId, project: {id: projectId}}},
    output: {
      ...experimentOutputInitState,
      settingsList: {[taskId]: {id: taskId, groupBy, xAxisType: 'iter', hiddenMetricsScalar: [] as string[], projectLevel: false}},
      metricsHistogramCharts: scalars
    }
  },
  router: {params: {experimentId: taskId, projectId}},
  rootProjects: {selectedProject: {id: projectId}},
  models: {info: {}, view: {}}
});

describe('ExperimentOutputScalarsComponent', () => {
  let store: MockStore;
  let component: ExperimentOutputScalarsComponent;

  const setup = (groupBy: GroupByCharts) => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideMockStore({initialState: buildState(groupBy)}),
        {provide: RefreshService, useValue: {tick: EMPTY}},
        {provide: ReportCodeEmbedService, useValue: {createCode: (): void => undefined}}
      ]
    });
    store = TestBed.inject(MockStore);
    component = TestBed.runInInjectionContext(() => new ExperimentOutputScalarsComponent());
    TestBed.tick();
  };

  const setGroupBy = (groupBy: GroupByCharts) => {
    store.setState(buildState(groupBy));
    TestBed.tick();
  };

  const setScalars = (scalars: HistogramCharts) => {
    store.setState(buildState('none', scalars));
    TestBed.tick();
  };

  const graphs = () => component.graphs();

  it('converts split scalars for groupBy none', () => {
    setup('none');
    expect(Object.keys(graphs()).sort()).toEqual(['Latency', 'Session :monitor:machine']);
    // one frame per variant
    expect(graphs()['Session :monitor:machine'].length).toBe(2);
  });

  it('re-converts on groupBy change even when the x-axis type does not fit the data', () => {
    setup('none');
    expect(graphs()['Session :monitor:machine'].length).toBe(2);

    setGroupBy('metric');

    // one frame per metric - not the stale split frames
    expect(graphs()['Session :monitor:machine'].length).toBe(1);
    expect(graphs()['Latency'].length).toBe(1);
  });

  it('keeps appliedGroupBy in sync with the converted graphs', () => {
    setup('none');
    expect(component['appliedGroupBy']()).toBe('none');

    setGroupBy('metric');
    expect(component['appliedGroupBy']()).toBe('metric');

    setGroupBy('none');
    expect(component['appliedGroupBy']()).toBe('none');
    expect(graphs()['Latency'].length).toBe(2);
  });

  // DAG-20264: resetting a task dispatches resetOutput(), which nulls metricsHistogramCharts.
  // The effect used to skip that null, leaving the wiped run's converted charts on screen.
  it('drops the converted graphs when the task\'s scalars are reset', () => {
    setup('none');
    expect(graphs()).toBeDefined();

    setScalars(null);

    expect(graphs()).toBeUndefined();
    expect(component.scalarList()).toEqual({});
    expect(component['appliedGroupBy']()).toBeNull();
  });
});
