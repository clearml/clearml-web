import {workersReducer, WorkersState} from './workers.reducer';
import {reducer as queuesReducer, State as QueuesState} from './queues.reducer';
import {resetWorkers, setWorkers, setWorkersColumnWidth, WorkerExt} from '../actions/workers.actions';
import {queueActions, Queue} from '../actions/queues.actions';

// Column widths are the one part of this slice that is a user preference: they are synced to
// users.set_preferences and must therefore survive the reset dispatched when leaving the page.

const workersInit = () => workersReducer(undefined, {type: '@@init'});
const queuesInit = () => queuesReducer(undefined, {type: '@@init'});

describe('workers reducer — column widths', () => {
  it('starts with no widths', () => {
    expect(workersInit().columnsWidth).toEqual({});
  });

  it('stores a resized column width', () => {
    const state = workersReducer(workersInit(), setWorkersColumnWidth({columnId: 'id', widthPx: 320}));

    expect(state.columnsWidth).toEqual({id: 320});
  });

  it('keeps widths of other columns and overwrites the resized one', () => {
    let state = workersReducer(workersInit(), setWorkersColumnWidth({columnId: 'id', widthPx: 320}));
    state = workersReducer(state, setWorkersColumnWidth({columnId: 'task.name', widthPx: 500}));
    state = workersReducer(state, setWorkersColumnWidth({columnId: 'id', widthPx: 200}));

    expect(state.columnsWidth).toEqual({id: 200, 'task.name': 500});
  });

  it('keeps the widths when the page resets, while clearing the fetched data', () => {
    let state = workersReducer(workersInit(), setWorkersColumnWidth({columnId: 'id', widthPx: 320}));
    state = workersReducer(state, setWorkers({workers: [{id: 'w1'} as WorkerExt]}));

    const afterReset: WorkersState = workersReducer(state, resetWorkers());

    expect(afterReset.columnsWidth).toEqual({id: 320});
    expect(afterReset.data).toBeNull();
  });
});

describe('queues reducer — column widths', () => {
  it('starts with no widths', () => {
    expect(queuesInit().columnsWidth).toEqual({});
  });

  it('stores a resized column width', () => {
    const state = queuesReducer(queuesInit(), queueActions.setColumnWidth({columnId: 'caption', widthPx: 400}));

    expect(state.columnsWidth).toEqual({caption: 400});
  });

  it('keeps the widths when the page resets, while clearing the fetched data', () => {
    let state = queuesReducer(queuesInit(), queueActions.setColumnWidth({columnId: 'caption', widthPx: 400}));
    state = queuesReducer(state, queueActions.setQueues({queues: [{id: 'q1'} as Queue]}));

    const afterReset: QueuesState = queuesReducer(state, queueActions.resetQueues());

    expect(afterReset.columnsWidth).toEqual({caption: 400});
    expect(afterReset.data).toBeNull();
  });
});
