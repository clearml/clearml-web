import {ComponentFixture, TestBed} from '@angular/core/testing';
import {ActivatedRoute} from '@angular/router';
import {EffectsModule} from '@ngrx/effects';
import {StoreModule} from '@ngrx/store';
import {MockStore, provideMockStore} from '@ngrx/store/testing';
import {BehaviorSubject, EMPTY, of} from 'rxjs';
import {ApiEventsService} from '~/business-logic/api-services/events.service';
import {ApiProjectsService} from '~/business-logic/api-services/projects.service';
import {ApiTasksService} from '~/business-logic/api-services/tasks.service';
import {searchInitState} from '@common/common-search/common-search.reducer';
import {initRootProjects} from '@common/core/reducers/projects.reducer';
import {initViewState} from '@common/core/reducers/view.reducer';
import {initUsers} from '@common/core/reducers/users-reducer';
import {initialState as colorsInitialState} from '@common/shared/ui-components/directives/choose-color/choose-color.reducer';
import {CommonExperimentsInfoEffects} from '@common/experiments/effects/common-experiments-info.effects';
import {experimentOutputInitState} from '@common/experiments/reducers/experiment-output.reducer';
import {experimentsViewInitialState} from '@common/experiments/reducers/experiments-view.reducer';
import * as experimentsActions from '@common/experiments/actions/common-experiments-view.actions';
import {ColorHashService} from '@common/shared/services/color-hash/color-hash.service';
import {ITableExperiment} from './shared/common-experiment-model.model';

import {ExperimentsComponent} from './experiments.component';

// Regression cover for DAG-20231: switching sub-projects used to auto-open `experiments[0]` while
// the store still held the *previous* project's rows, so the info pane rendered a task belonging to
// another project under the new project's URL.

const taskOfProjectA = {
  id: 't-a', name: 'task of project A', status: 'completed', system_tags: [],
  project: {id: 'project-a', name: 'A'}
} as unknown as ITableExperiment;

const taskOfProjectB = {
  id: 't-b', name: 'task of project B', status: 'completed', system_tags: [],
  project: {id: 'project-b', name: 'B'}
} as unknown as ITableExperiment;

const stateWith = (projectId: string, experiments: ITableExperiment[] | null) => ({
  rootProjects: initRootProjects,
  commonSearch: searchInitState,
  // `features: []` - HeaderMenuService.setupProjectHeaderTabs() (invoked when the project's tabs
  // are (re)computed) reads `selectFeatures(state).includes(...)`; without it the same-project,
  // non-empty-queryParams path (exercised by the re-arm test below) throws on undefined.
  users: {...initUsers, features: [] as string[]},
  views: initViewState,
  colorsPreference: colorsInitialState,
  router: {
    url: `/projects/${projectId}/tasks`, params: {projectId}, queryParams: {},
    config: [] as string[], data: {}
  },
  experiments: {
    view: {...experimentsViewInitialState, experiments, tableMode: 'info' as const},
    output: experimentOutputInitState
  }
});

describe('ExperimentsComponent', () => {
  let component: ExperimentsComponent;
  let fixture: ComponentFixture<ExperimentsComponent>;
  let store: MockStore;
  let dispatched: {type: string; experiment?: ITableExperiment}[];
  let queryParams: BehaviorSubject<Record<string, string>>;

  // the component's selection pipeline is debounceTime(0), i.e. a macrotask - let it drain
  const flush = () => new Promise(resolve => setTimeout(resolve, 0));

  const emit = (projectId: string, experiments: ITableExperiment[] | null) => {
    store.setState(stateWith(projectId, experiments));
    store.refreshState();
  };

  beforeEach(async () => {
    queryParams = new BehaviorSubject<Record<string, string>>({});

    await TestBed.configureTestingModule({
      imports: [ExperimentsComponent, StoreModule.forRoot({}), EffectsModule.forRoot([])],
      providers: [
        provideMockStore({initialState: stateWith('project-a', [taskOfProjectA])}),
        {
          provide: ActivatedRoute,
          useValue: {
            queryParams,
            snapshot: {
              params: {projectId: 'project-a'},
              queryParams: {},
              data: {},
              firstChild: null
            },
            parent: {snapshot: {params: {projectId: 'project-a'}}}
          }
        },
        {provide: ApiEventsService, useValue: {}},
        {provide: ApiProjectsService, useValue: {}},
        {provide: ApiTasksService, useValue: {tasksGetAllEx: () => of({tasks: []})}},
        {provide: CommonExperimentsInfoEffects, useValue: {getExperimentInfo$: EMPTY}},
        ColorHashService
      ]
    }).compileComponents();

    store = TestBed.inject(MockStore);
    dispatched = [];
    const dispatch = store.dispatch.bind(store);
    vi.spyOn(store, 'dispatch').mockImplementation(((action: {type: string}) => {
      dispatched.push(action);
      dispatch(action as never);
    }) as never);

    fixture = TestBed.createComponent(ExperimentsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await flush();
    dispatched.length = 0;
  });

  const dispatchedTypes = () => dispatched.map(action => action.type);

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('drops the previous project\'s tasks when the project changes', async () => {
    component.shouldOpenDetails = true;

    // The router lands on project B while the store still holds project A's rows...
    emit('project-b', [taskOfProjectA]);
    // ...and the component's resetExperiments empties them in the same tick. MockStore does not run
    // reducers, so stand in for the resetExperiments handler here; that it was really dispatched is
    // asserted below.
    emit('project-b', null);
    await flush();

    // the stale row of project A must never be auto-opened under project B
    expect(dispatchedTypes()).not.toContain(experimentsActions.experimentSelectionChanged.type);
    expect(dispatchedTypes()).toContain(experimentsActions.resetExperiments.type);
  });

  it('still auto-opens the first task once the new project\'s tasks arrive', async () => {
    component.shouldOpenDetails = true;

    emit('project-b', [taskOfProjectA]);
    emit('project-b', null);
    await flush();
    dispatched.length = 0;

    emit('project-b', [taskOfProjectB]);
    await flush();

    const selectionChanged = dispatched
      .find(action => action.type === experimentsActions.experimentSelectionChanged.type);

    expect(selectionChanged).toBeTruthy();
    expect(selectionChanged.experiment.id).toBe(taskOfProjectB.id);
  });

  it('re-arms auto-open for the new project even if an earlier emission (e.g. a search) already ' +
    'consumed the flag on the previous project - otherwise the switch silently falls back to Table ' +
    'View (DAG-20231, comment 83772)', async () => {
    // Non-empty query params so emptyUrlInit() (which would also re-arm the flag) never runs - the
    // real-world URL always carries params like `columns`/`viewAsRole`.
    queryParams.next({viewAsRole: 'user'});
    await flush();

    // The flag was already spent while still on project A (e.g. selectExperimentFromUrl() ran once
    // for a search result).
    component.shouldOpenDetails = false;

    // The router lands on project B while the store still holds project A's rows...
    emit('project-b', [taskOfProjectA]);
    // ...then they're cleared, same as every other project switch.
    emit('project-b', null);
    await flush();
    dispatched.length = 0;

    // Project B's own rows arrive.
    emit('project-b', [taskOfProjectB]);
    await flush();

    const selectionChanged = dispatched
      .find(action => action.type === experimentsActions.experimentSelectionChanged.type);
    expect(selectionChanged).toBeTruthy();
    expect(selectionChanged.experiment.id).toBe(taskOfProjectB.id);

    const tableModeActions = dispatched.filter(action => action.type === experimentsActions.setTableMode.type) as unknown as {mode: string}[];
    expect(tableModeActions.every(action => action.mode !== 'table')).toBe(true);
  });
});
