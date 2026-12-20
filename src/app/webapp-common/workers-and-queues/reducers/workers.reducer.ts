import {createReducer, on} from '@ngrx/store';
import {WorkerExt, setWorkers, workersTableSetSort, setSelectedWorker, setStats, setStatsParams, resetWorkers,
  setWorkersColumnWidth} from '../actions/workers.actions';
import {TABLE_SORT_ORDER, SortMeta} from '../../shared/ui-components/data/table/table.consts';
import {TIME_INTERVALS} from '../workers-and-queues.consts';
import {Topic} from '@common/shared/components/charts/line-chart/line-chart.component';

export interface WorkersState {
  data: WorkerExt[];
  selectedWorker: WorkerExt;
  stats: Topic[];
  selectedStatsTimeFrame: string;
  selectedStatsParam: string;
  tableSortFields: SortMeta[];
  columnsWidth: Record<string, number>;
}

const initWorkersStore: WorkersState = {
  data: null,
  selectedWorker: null,
  stats: null,
  selectedStatsTimeFrame: (3 * TIME_INTERVALS.HOUR).toString(),
  selectedStatsParam: 'cpu_usage;gpu_usage',
  tableSortFields: [{field: 'id', order: TABLE_SORT_ORDER.ASC}],
  columnsWidth: {},
};

export const workersReducer = createReducer(
  initWorkersStore,
  on(setWorkers, (state, action): WorkersState => ({...state, data: action.workers})),
  on(setSelectedWorker, (state, action): WorkersState => ({...state, selectedWorker: action.worker})),
  on(workersTableSetSort, (state, action): WorkersState => ({...state, tableSortFields: action.orders})),
  on(setStats, (state, action): WorkersState => ({...state, stats: action.data})),
  // Column widths are a user preference — they outlive the page, unlike the fetched data.
  on(resetWorkers, (state): WorkersState => ({...initWorkersStore, columnsWidth: state.columnsWidth})),
  on(setWorkersColumnWidth, (state, action): WorkersState => ({
    ...state,
    columnsWidth: {...state.columnsWidth, [action.columnId]: action.widthPx}
  })),
  on(setStatsParams, (state, action): WorkersState => ({
    ...state,
    selectedStatsTimeFrame: action.timeFrame,
    selectedStatsParam: action.param
  })),
);
