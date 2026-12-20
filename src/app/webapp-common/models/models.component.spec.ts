import {ComponentFixture, TestBed} from '@angular/core/testing';
import {ActivatedRoute} from '@angular/router';
import {EffectsModule} from '@ngrx/effects';
import {StoreModule} from '@ngrx/store';
import {MockStore, provideMockStore} from '@ngrx/store/testing';
import {BehaviorSubject, of} from 'rxjs';
import {ApiEventsService} from '~/business-logic/api-services/events.service';
import {ApiProjectsService} from '~/business-logic/api-services/projects.service';
import {ApiModelsService} from '~/business-logic/api-services/models.service';
import {AdminService} from '~/shared/services/admin.service';
import {searchInitState} from '@common/common-search/common-search.reducer';
import {initRootProjects} from '@common/core/reducers/projects.reducer';
import {initViewState} from '@common/core/reducers/view.reducer';
import {initUsers} from '@common/core/reducers/users-reducer';
import {initialState as colorsInitialState} from '@common/shared/ui-components/directives/choose-color/choose-color.reducer';
import {modelsInitialState} from '@common/models/reducers/models-view.reducer';
import * as modelsActions from '@common/models/actions/models-view.actions';
import {ColorHashService} from '@common/shared/services/color-hash/color-hash.service';
import {TableModel} from './shared/models.model';

import {ModelsComponent} from './models.component';

// jsdom/happy-dom has no IntersectionObserver; the table's "load more" row (dots-load-more) uses one
// via ScrollEndDirective and renders unconditionally here since `noMoreModels` defaults to false.
class IntersectionObserverStub {
  observe(): void {/* noop */}
  unobserve(): void {/* noop */}
  disconnect(): void {/* noop */}
}
(globalThis as unknown as {IntersectionObserver: unknown}).IntersectionObserver = IntersectionObserverStub;

// Regression cover for DAG-20231 (comment 83772): same pattern as experiments.component.spec.ts -
// switching sub-projects used to auto-open `models[0]` while the store still held the previous
// project's rows, and separately, an already-consumed `shouldOpenDetails` flag (e.g. from a search)
// made a later project switch silently fall back to Table View instead of keeping Details View open.

const modelOfProjectA = {
  id: 'm-a', name: 'model of project A', ready: true, system_tags: [],
  project: {id: 'project-a', name: 'A'}
} as unknown as TableModel;

const modelOfProjectB = {
  id: 'm-b', name: 'model of project B', ready: true, system_tags: [],
  project: {id: 'project-b', name: 'B'}
} as unknown as TableModel;

const stateWith = (projectId: string, models: TableModel[] | null) => ({
  rootProjects: initRootProjects,
  commonSearch: searchInitState,
  // `features: []` - HeaderMenuService.setupProjectHeaderTabs() (invoked when the project's tabs
  // are (re)computed) reads `selectFeatures(state).includes(...)`; without it the same-project,
  // non-empty-queryParams path (exercised by the re-arm test below) throws on undefined.
  users: {...initUsers, features: [] as string[]},
  views: initViewState,
  colorsPreference: colorsInitialState,
  router: {
    url: `/projects/${projectId}/models`, params: {projectId}, queryParams: {},
    config: [] as string[], data: {}
  },
  models: {
    view: {...modelsInitialState, models, tableMode: 'info' as const},
    info: {}
  }
});

describe('ModelsComponent', () => {
  let component: ModelsComponent;
  let fixture: ComponentFixture<ModelsComponent>;
  let store: MockStore;
  let dispatched: {type: string; model?: TableModel; mode?: string}[];
  let queryParams: BehaviorSubject<Record<string, string>>;

  // the component's selection pipeline is debounceTime(0), i.e. a macrotask - let it drain. 20ms
  // also clears sm-table's own resize-triggered debounce (5ms) inside this test's lifetime, instead
  // of it firing against an already-destroyed table during the next test's setup.
  const flush = () => new Promise(resolve => setTimeout(resolve, 20));

  const emit = (projectId: string, models: TableModel[] | null) => {
    store.setState(stateWith(projectId, models));
    store.refreshState();
  };

  beforeEach(async () => {
    queryParams = new BehaviorSubject<Record<string, string>>({});

    await TestBed.configureTestingModule({
      imports: [ModelsComponent, StoreModule.forRoot({}), EffectsModule.forRoot([])],
      providers: [
        provideMockStore({initialState: stateWith('project-a', [modelOfProjectA])}),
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
        {provide: ApiModelsService, useValue: {modelsGetAllEx: () => of({models: []})}},
        {provide: AdminService, useValue: {}},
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

    fixture = TestBed.createComponent(ModelsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await flush();
    dispatched.length = 0;
  });

  const dispatchedTypes = () => dispatched.map(action => action.type);

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('drops the previous project\'s models when the project changes', async () => {
    component.shouldOpenDetails = true;

    // The router lands on project B while the store still holds project A's rows...
    emit('project-b', [modelOfProjectA]);
    // ...and the component's resetState empties them in the same tick. MockStore does not run
    // reducers, so stand in for the resetState handler here; that it was really dispatched is
    // asserted below.
    emit('project-b', null);
    await flush();

    // the stale row of project A must never be auto-opened under project B
    expect(dispatchedTypes()).not.toContain(modelsActions.modelSelectionChanged.type);
    expect(dispatchedTypes()).toContain(modelsActions.resetState.type);
  });

  it('still auto-opens the first model once the new project\'s models arrive', async () => {
    component.shouldOpenDetails = true;

    emit('project-b', [modelOfProjectA]);
    emit('project-b', null);
    await flush();
    dispatched.length = 0;

    emit('project-b', [modelOfProjectB]);
    await flush();

    const selectionChanged = dispatched
      .find(action => action.type === modelsActions.modelSelectionChanged.type);

    expect(selectionChanged).toBeTruthy();
    expect(selectionChanged.model.id).toBe(modelOfProjectB.id);
  });

  it('re-arms auto-open for the new project even if an earlier emission (e.g. a search) already ' +
    'consumed the flag on the previous project - otherwise the switch silently falls back to Table ' +
    'View (DAG-20231, comment 83772)', async () => {
    // Non-empty query params so emptyUrlInit() (which would also re-arm the flag) never runs - the
    // real-world URL always carries params like `columns`/`viewAsRole`.
    queryParams.next({viewAsRole: 'user'});
    await flush();

    // The flag was already spent while still on project A (e.g. selectModelFromUrl() ran once for
    // a search result).
    component.shouldOpenDetails = false;

    // The router lands on project B while the store still holds project A's rows...
    emit('project-b', [modelOfProjectA]);
    // ...then they're cleared, same as every other project switch.
    emit('project-b', null);
    await flush();
    dispatched.length = 0;

    // Project B's own rows arrive.
    emit('project-b', [modelOfProjectB]);
    await flush();

    const selectionChanged = dispatched
      .find(action => action.type === modelsActions.modelSelectionChanged.type);
    expect(selectionChanged).toBeTruthy();
    expect(selectionChanged.model.id).toBe(modelOfProjectB.id);

    const tableModeActions = dispatched.filter(action => action.type === modelsActions.setTableMode.type) as unknown as {mode: string}[];
    expect(tableModeActions.every(action => action.mode !== 'table')).toBe(true);
  });
});
