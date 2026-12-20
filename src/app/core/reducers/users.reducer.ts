import {createReducer, createSelector, on} from '@ngrx/store';

import {FeaturesEnum} from '~/business-logic/model/users/featuresEnum';
import {initUsers, users, usersReducerFunctions, UsersState} from '@common/core/reducers/users-reducer';
import {resetCurrentUser, setCurrentUser} from '../actions/users.action';

export const selectHasDataFeature = createSelector(users, state => false);

export const usersReducer = createReducer<UsersState>(initUsers,
  ...usersReducerFunctions,
  on(setCurrentUser, (state, action): UsersState => ({
    ...state,
    currentUser: action.user,
    gettingStarted: action.gettingStarted,
    activeWorkspace: action.user?.company,
    settings: action.settings,
    userWorkspaces: [action.user?.company],
  })),
  on(resetCurrentUser, (state): UsersState => ({...state, currentUser: null})),
);

export const selectFeatures = createSelector(users, (): FeaturesEnum[] => null);
export const selectInvitesPending = createSelector(users, state => [] as unknown[]);
// KliqueView role options are Enterprise-only; open has no role list to view "as".
export const selectRoleOptions = createSelector(users, () => [] as {role: string; display_name: string}[]);
