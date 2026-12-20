import {TestBed} from '@angular/core/testing';
import {firstValueFrom, of} from 'rxjs';
import {UserPreferences} from './user-preferences';
import {ApiUsersService} from '~/business-logic/api-services/users.service';

const deepFreeze = <T>(obj: T): T => {
  Object.values(obj as object).forEach(value => {
    if (value && typeof value === 'object') {
      deepFreeze(value);
    }
  });
  return Object.freeze(obj);
};

describe('UserPreferences', () => {
  let service: UserPreferences;
  const usersService = {
    usersGetPreferences: vi.fn(),
    usersSetPreferences: vi.fn(() => of({})),
  };

  beforeEach(() => {
    vi.useFakeTimers();
    const storage = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    usersService.usersGetPreferences.mockReturnValue(of({preferences: {version: 1, views: {tableMode: 'table'}}}));
    TestBed.configureTestingModule({
      providers: [{provide: ApiUsersService, useValue: usersService}]
    });
    service = TestBed.inject(UserPreferences);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('keeps working after the loaded preferences are frozen by the store', async () => {
    const loaded = await firstValueFrom(service.loadPreferences());
    // what the store's strictActionImmutability check does to the dispatched setPreferences payload
    deepFreeze(loaded);

    expect(() => service.setPreferences('users', {showHidden: true})).not.toThrow();
    expect(() => service.setPreferences(['views', 'tableMode'], 'cards')).not.toThrow();
    expect(service.getPreferences('users')).toEqual({showHidden: true});
    expect(service.getPreferences('views')).toEqual({tableMode: 'cards'});
  });
});
