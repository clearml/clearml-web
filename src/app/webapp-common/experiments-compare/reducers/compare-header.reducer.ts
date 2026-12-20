import {FilterMetadata} from '@common/shared/ui-components/data/table/table.consts';
import {resetSelectCompareHeader, setExperimentsUpdateTime, setExportTable, setHideIdenticalFields, setShowGlobalLegend, setShowMetricValuesChart, setShowRowExtremes} from '../actions/compare-header.actions';
import {createReducer, on} from '@ngrx/store';
import {Params} from '@angular/router';

export interface CompareHeaderState {
  hideIdenticalRows: boolean;
  showRowExtremes: boolean;
  showMetricValuesChart: boolean;
  showGlobalLegend: boolean;
  viewMode: string;
  autoRefresh: boolean;
  navigationPreferences: Params;
  experimentsUpdateTime: Record<string, Date>;
  viewArchived: boolean;
  exportTable: boolean;
}


export const initialState: CompareHeaderState = {
  hideIdenticalRows: false,
  showRowExtremes: false,
  showMetricValuesChart: true,
  showGlobalLegend: false,
  viewMode: 'values',
  autoRefresh: false,
  navigationPreferences: {},
  experimentsUpdateTime: {},
  viewArchived: false,
  exportTable: false
};

export const compareHeader = createReducer(
  initialState,
  on(setHideIdenticalFields, (state: CompareHeaderState, {payload}) => ({...state, hideIdenticalRows: payload})),
  on(setShowRowExtremes, (state: CompareHeaderState, {payload}) => ({...state, showRowExtremes: payload})),
  on(setShowMetricValuesChart, (state: CompareHeaderState, {payload}): CompareHeaderState => ({...state, showMetricValuesChart: payload})),
  on(setShowGlobalLegend, (state: CompareHeaderState) => ({...state, showGlobalLegend: !state.showGlobalLegend})),
  on(setExperimentsUpdateTime, (state: CompareHeaderState, {payload}) => ({...state, experimentsUpdateTime: payload})),
  on(resetSelectCompareHeader, (state, action) => ({
    ...initialState,
    // Kept even on a full reset: this one is persisted to localStorage, and leaving the compare
    // page would otherwise write the default back over the user's choice.
    showMetricValuesChart: state.showMetricValuesChart,
    ...(!action.fullReset && {
      viewArchived: state.viewArchived,
      showGlobalLegend: state.showGlobalLegend,
      showRowExtremes: state.showRowExtremes,
    })
  })),
  on(setExportTable, (state, action) => ({...state, exportTable: action.export})),
);
