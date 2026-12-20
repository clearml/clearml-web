import {createFeatureSelector, createReducer, createSelector, on} from '@ngrx/store';
import * as actions from './common-delete-dialog.actions';

export type CloudProviders = 'fs' | 'gc' | 's3' | 'azure' | 'misc';

export interface DeleteEntityDialog {
  numberOfSourcesToDelete: number;
  failedDelete: string[];
  failedEntitiesDelete: {id: string; name: string; message: string}[];
}

const deleteEntityInitState: DeleteEntityDialog = {
  numberOfSourcesToDelete: null,
  failedDelete: [],
  failedEntitiesDelete: []
};

export const selectDeleteEntityDialog = createFeatureSelector<DeleteEntityDialog>('deleteEntityDialog');
export const selectNumberOfSourcesToDelete = createSelector(selectDeleteEntityDialog, (state): number => state.numberOfSourcesToDelete);
export const selectFilesFailedToDelete = createSelector(selectDeleteEntityDialog, (state): string[] => state.failedDelete);
export const selectEntitiesFailedToDelete = createSelector(selectDeleteEntityDialog, (state): {id: string; name: string; message: string}[] => state.failedEntitiesDelete);

export const commonDeleteDialogReducer = createReducer(
  deleteEntityInitState,
  on(actions.setNumberOfSourcesToDelete, (state, action): DeleteEntityDialog => ({
    ...state,
    numberOfSourcesToDelete: action.numberOfFiles === -1 ? state.numberOfSourcesToDelete - 1 : action.numberOfFiles
  })),
  on(actions.addFailedDeletedFile, (state, action): DeleteEntityDialog => ({
    ...state,
    failedDelete: state.failedDelete.includes(action.filePath) ? state.failedDelete : [...state.failedDelete, action.filePath],
    numberOfSourcesToDelete: state.numberOfSourcesToDelete - 1
  })),
  on(actions.addFailedDeletedFiles, (state, action): DeleteEntityDialog => ({
    ...state,
    failedDelete: Array.from(new Set([...state.failedDelete, ...action.filePaths])).sort(),
    numberOfSourcesToDelete: state.numberOfSourcesToDelete - action.filePaths.length
  })),
  on(actions.setFailedDeletedEntities, (state, action): DeleteEntityDialog => ({
    ...state,
    failedEntitiesDelete: action.failedEntities
  })),
  on(actions.resetDeleteState, (state): DeleteEntityDialog => ({
    ...state, failedDelete: [], numberOfSourcesToDelete: null, failedEntitiesDelete: []
  })),
);
