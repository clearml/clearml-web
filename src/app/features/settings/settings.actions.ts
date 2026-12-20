import {createActionGroup, props} from '@ngrx/store';
import {StorageGetSettingsResponse} from '~/business-logic/model/storage/storageGetSettingsResponse';


export const CredentialsSettingsActions = createActionGroup({
  source: 'Settings Credentials',
  events: {
    'get credentials': props<{scope: 'tenant' | 'user'}>(),
    'set credentials': props<{credentials: StorageGetSettingsResponse}>(),
    'update credentials': props<{credentials: StorageGetSettingsResponse; scope: 'tenant' | 'user'}>()
  }
});
