import {ComponentFixture, TestBed} from '@angular/core/testing';
import {MockStore, provideMockStore} from '@ngrx/store/testing';
import {ActivatedRoute} from '@angular/router';

import {experimentOutputInitState} from '@common/experiments/reducers/experiment-output.reducer';
import {experimentsViewInitialState} from '@common/experiments/reducers/experiments-view.reducer';
import {initialState as experimentInfoInitialState} from '~/features/experiments/reducers/experiment-info.reducer';
import {MetricsPlotEvent} from '~/business-logic/model/events/metricsPlotEvent';

import {ExperimentOutputPlotsComponent} from './experiment-output-plots.component';

const plot = {
  metric: 'loss',
  variant: 'train',
  iter: 0,
  task: 'task-1',
  plot_str: JSON.stringify({data: [{type: 'scatter', x: [1, 2], y: [3, 4]}], layout: {}})
} as MetricsPlotEvent;

const stateWith = (plots: MetricsPlotEvent[] | null) => ({
  experiments: {
    view: experimentsViewInitialState,
    info: experimentInfoInitialState,
    output: {...experimentOutputInitState, metricsPlotsCharts: plots}
  },
  router: {params: {experimentId: 'task-1'}},
  rootProjects: {selectedProject: null as unknown},
  views: {plotlyReady: false}
});

describe('ExperimentOutputPlotsComponent', () => {
  let component: ExperimentOutputPlotsComponent;
  let fixture: ComponentFixture<ExperimentOutputPlotsComponent>;
  let store: MockStore;

  const emit = (plots: MetricsPlotEvent[] | null) => {
    store.setState(stateWith(plots));
    store.refreshState();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ExperimentOutputPlotsComponent],
      providers: [
        provideMockStore({initialState: stateWith(null)}),
        {
          provide: ActivatedRoute,
          useValue: {snapshot: {params: {}, queryParams: {}, data: {}, routeConfig: {data: {minimized: true}}}}
        }
      ]
    }).compileComponents();

    store = TestBed.inject(MockStore);
    fixture = TestBed.createComponent(ExperimentOutputPlotsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders the plots once they land in the store', () => {
    emit([plot]);

    expect(component.graphs).toBeDefined();
    expect(component.plotsListLength).toBe(1);
  });

  // DAG-20264: resetting a task dispatches resetOutput(), which nulls metricsPlotsCharts. The
  // component used to filter that null out and keep showing the wiped run's converted graphs.
  it('drops the converted graphs when the task\'s plots are reset', () => {
    emit([plot]);
    emit(null);

    expect(component.graphs).toBeUndefined();
    expect(component.plotsList).toBeUndefined();
    expect(component.plotsListLength).toBe(0);
  });
});
