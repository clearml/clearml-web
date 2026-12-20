import {ComponentFixture, TestBed} from '@angular/core/testing';
import {MockStore, provideMockStore} from '@ngrx/store/testing';
import {of} from 'rxjs';

import {ApiEventsService} from '~/business-logic/api-services/events.service';
import {experimentOutputInitState} from '@common/experiments/reducers/experiment-output.reducer';
import {experimentsViewInitialState} from '@common/experiments/reducers/experiments-view.reducer';
import {initialState as experimentInfoInitialState} from '~/features/experiments/reducers/experiment-info.reducer';

import {ExperimentOutputLogComponent} from './experiment-output-log.component';

const stateWith = (started: string | undefined) => ({
  experiments: {
    view: experimentsViewInitialState,
    info: {...experimentInfoInitialState, selectedExperiment: {id: 'task-1', started}},
    output: experimentOutputInitState
  },
  router: {params: {projectId: 'project-1', experimentId: 'task-1'}},
  rootProjects: {selectedProject: null as unknown},
  views: {themeMode: 'light'}
});

describe('ExperimentOutputLogComponent', () => {
  let component: ExperimentOutputLogComponent;
  let fixture: ComponentFixture<ExperimentOutputLogComponent>;
  let store: MockStore;
  let getTaskLog: ReturnType<typeof vi.fn>;

  const emit = (started: string | undefined) => {
    store.setState(stateWith(started));
    store.refreshState();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    getTaskLog = vi.fn().mockReturnValue(of({events: [], total: 0}));

    await TestBed.configureTestingModule({
      imports: [ExperimentOutputLogComponent],
      providers: [
        provideMockStore({initialState: stateWith('2026-01-01T10:00:00Z')}),
        {provide: ApiEventsService, useValue: {eventsGetTaskLog: getTaskLog}}
      ]
    }).compileComponents();

    store = TestBed.inject(MockStore);
    fixture = TestBed.createComponent(ExperimentOutputLogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('fetches the log of the task it is showing', () => {
    expect(component).toBeTruthy();
    expect(getTaskLog).toHaveBeenCalledTimes(1);
    expect(getTaskLog.mock.calls[0][0]).toMatchObject({task: 'task-1'});
  });

  // DAG-20264: tasks.reset clears `started`, and the old guard (`&& currExperimentStartedTime()`)
  // made exactly that case a no-op, so the wiped run's log stayed on screen until a page reload.
  it('empties the log when the task is reset and loses its started time', () => {
    emit(undefined);

    expect(component['log']()).toEqual([]);
    // false, not null - null renders neither the log nor the NO LOG DATA placeholder
    expect(component['hasLog']()).toBe(false);
  });

  // The backend deletes the run's events asynchronously, so a read issued now would race that
  // delete and hand back the log we are dropping. We know a reset task has no log.
  it('does not re-read the log from the backend on reset', () => {
    emit(undefined);

    expect(getTaskLog).toHaveBeenCalledTimes(1);
  });

  it('re-reads the log when the task is run again and gets a new started time', () => {
    emit(undefined);
    emit('2026-01-02T09:00:00Z');
    emit('2026-01-02T11:00:00Z');

    expect(getTaskLog).toHaveBeenCalledTimes(2);
    expect(getTaskLog.mock.calls[1][0]).toMatchObject({task: 'task-1'});
  });

  it('leaves the log alone while the task keeps the same started time', () => {
    emit('2026-01-01T10:00:00Z');

    expect(getTaskLog).toHaveBeenCalledTimes(1);
  });
});
