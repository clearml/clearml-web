import {ActionCreator, createSelector, ReducerTypes} from '@ngrx/store';

export interface CommonLoginState {
  inviteId: string;
  error: string;
}

export const initCommonLoginState: CommonLoginState = {
  inviteId: null,
  error: null,
};

export const login = (state: {login: CommonLoginState}) => state.login as CommonLoginState;

export const selectInviteId = createSelector(login, state => state?.inviteId);
export const selectLoginError = createSelector(login, state => state?.error);

export const loginReducers = [
] as ReducerTypes<CommonLoginState, ActionCreator[]>[];
