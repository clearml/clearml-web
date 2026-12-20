import {commonAuthReducer, Credentials, initAuth, selectAuth} from '@common/core/reducers/common-auth-reducer';
import {createReducer, createSelector} from '@ngrx/store';

const extraCredentials: Credentials[] = [];
const services: {type: string}[] = [];

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const selectExtraCredentials = createSelector(selectAuth, state => extraCredentials);
export const selectCompanyPreSignServices = createSelector(selectAuth, state => services);
export const selectCredentialExpirationEnabled = createSelector(selectAuth, state => false);

export const authReducer = createReducer(
  initAuth,
  ...commonAuthReducer
);
