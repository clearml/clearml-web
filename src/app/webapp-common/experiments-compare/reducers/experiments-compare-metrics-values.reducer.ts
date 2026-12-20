import * as actions from '../actions/experiments-compare-metrics-values.actions';
import {Task} from '~/business-logic/model/tasks/task';
import {createReducer, on} from '@ngrx/store';

export interface MetricSortBy {
  keyOrValue?: 'key' | 'value';
  order?: 'asc' | 'desc';
  keyOrder?: string[];
}

export interface MetricValuesChartTask {
  id: string;
  name: string;
}

export interface MetricValuesChartGroup {
  metric: string;
  variant: string;
  /** Task id → the value of the currently selected value mode, or null when the task has none. */
  values: Record<string, number>;
}

/**
 * The rows the scalars compare table currently shows, in the shape the grouped bar chart above it
 * draws. The table owns the metric/variant selection, the text filter and the value mode, so it is
 * the single source of truth and republishes this on every change. Reset with the rest of the slice
 * when the values view is left, so the chart disappears with it.
 */
export interface MetricValuesChartData {
  tasks: MetricValuesChartTask[];
  colors: Record<string, string>;
  /** Human name of the active value mode - 'Last Value' / 'Min Value' / 'Max Value'. */
  valueName: string;
  groups: MetricValuesChartGroup[];
}

export interface IExperimentCompareMetricsValuesState {
  experiments: Task[];
  chartData: MetricValuesChartData;
}

export const initialState: IExperimentCompareMetricsValuesState = {
  experiments : null,
  chartData: null,
};

export const experimentsCompareMetricsValuesReducer = createReducer(
  initialState,
  on(actions.setComparedExperiments, (state, action): IExperimentCompareMetricsValuesState => ({...state, experiments: action.experiments})),
  on(actions.setMetricValuesChartData, (state, action): IExperimentCompareMetricsValuesState => ({...state, chartData: action.data})),
  on(actions.resetState, (): IExperimentCompareMetricsValuesState => ({...initialState})),

);
