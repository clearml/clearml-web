import {TestBed} from '@angular/core/testing';
import {HttpClient} from '@angular/common/http';
import {MatDialog} from '@angular/material/dialog';
import {MockStore, provideMockStore} from '@ngrx/store/testing';
import {of} from 'rxjs';
import {vi} from 'vitest';
import {FeaturesEnum} from '~/business-logic/model/users/featuresEnum';
import {selectFeatures} from '~/core/reducers/users.reducer';
import {selectRouterConfig} from '../../core/reducers/router-reducer';
import {selectFirstLogin, selectNeverShowAppChanges} from '../../core/reducers/view.reducer';
import {selectCurrentUser, selectIsAdmin} from '../../core/reducers/users-reducer';
import {neverShowChangesAgain} from '../../core/actions/layout.actions';
import {Change, ChangesService} from './changes.service';

const OLDER_CHANGE: Change = {
  version: '3.23.0', title: 'Access rules', content: '', image: '', feature: 'permissions' as FeaturesEnum
};
const NEWER_CHANGE: Change = {
  version: '3.32.0', title: 'App instance visibility', content: '', image: '', feature: 'applications' as FeaturesEnum
};

interface SetupOptions {
  changes?: Change[];
  lastApprovedVersion?: string;
  createdInVersion?: string;
  features?: FeaturesEnum[];
}

describe('ChangesService', () => {
  let service: ChangesService;
  let store: MockStore;
  let matDialog: {open: ReturnType<typeof vi.fn>; openDialogs: unknown[]};
  let afterClosed: boolean;

  function setup(options: SetupOptions = {}) {
    const {
      changes = [OLDER_CHANGE, NEWER_CHANGE],
      lastApprovedVersion = null,
      createdInVersion = '3.0.0',
      features = ['permissions', 'applications'] as FeaturesEnum[],
    } = options;

    matDialog = {
      open: vi.fn().mockReturnValue({afterClosed: () => of(afterClosed)}),
      openDialogs: [],
    };

    TestBed.configureTestingModule({
      providers: [
        provideMockStore({
          selectors: [
            {selector: selectRouterConfig, value: ['projects']},
            {selector: selectCurrentUser, value: {id: 'user-1', created_in_version: createdInVersion}},
            {selector: selectFirstLogin, value: false},
            {selector: selectIsAdmin, value: true},
            {selector: selectFeatures, value: features},
            {selector: selectNeverShowAppChanges, value: lastApprovedVersion},
          ]
        }),
        {provide: HttpClient, useValue: {get: () => of({changes})}},
        {provide: MatDialog, useValue: matDialog},
      ]
    });

    store = TestBed.inject(MockStore);
    service = TestBed.inject(ChangesService);
  }

  function openedTitle(): string {
    return matDialog.open.mock.calls[0][1].data.mainTitle;
  }

  // The auto-popup debounces (1000ms). Tests run zoneless, so fakeAsync/tick aren't available -
  // drive the timer with vitest's fake timers. The service subscribes in its constructor, so it
  // has to be built while they're installed.
  const withDebounce = (run: () => void) => {
    vi.useFakeTimers();
    try {
      run();
      vi.advanceTimersByTime(1000);
    } finally {
      vi.useRealTimers();
    }
  };

  // The test environment provides no localStorage, and the service keeps its 2h cooldown there.
  const storage = new Map<string, string>();
  beforeAll(() => Object.defineProperty(window, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    },
  }));

  beforeEach(() => {
    afterClosed = false;
    // A leftover cooldown timestamp would suppress the auto-popup.
    storage.clear();
  });

  it('should be created', () => {
    setup();
    expect(service).toBeTruthy();
  });

  it('has no changes until the config is loaded', () => {
    setup();
    expect(service.hasChanges()).toBe(false);

    service.initChangesService();
    expect(service.hasChanges()).toBe(true);
  });

  describe('the version the modal is about is the newest change, not the first one listed', () => {
    it('titles the modal with the newest version when it is listed last', () => {
      setup({changes: [OLDER_CHANGE, NEWER_CHANGE]});
      service.initChangesService();

      service.showChangesModal();

      expect(openedTitle()).toBe('IMPORTANT CHANGES IN v3.32.0');
    });

    it('titles the modal with the newest version regardless of list order', () => {
      setup({changes: [NEWER_CHANGE, OLDER_CHANGE]});
      service.initChangesService();

      service.showChangesModal();

      expect(openedTitle()).toBe('IMPORTANT CHANGES IN v3.32.0');
    });

    it('records the newest version when the user asks not to be shown the changes again', () => {
      afterClosed = true;
      setup({changes: [OLDER_CHANGE, NEWER_CHANGE]});
      service.initChangesService();
      const dispatch = vi.spyOn(store, 'dispatch');

      service.showChangesModal();

      expect(dispatch).toHaveBeenCalledWith(neverShowChangesAgain({version: '3.32.0'}));
    });

    it('follows the filtered list - the newest change the user is actually shown', () => {
      // Without the `applications` feature only the 3.23 change survives the filter.
      setup({features: ['permissions'] as FeaturesEnum[]});
      service.initChangesService();

      service.showChangesModal();

      expect(openedTitle()).toBe('IMPORTANT CHANGES IN v3.23.0');
    });
  });

  describe('auto-opening the modal', () => {
    it('opens when a newer change exists than the one the user last dismissed', () => {
      // Regression: keyed off the first entry (3.23.0) this stayed suppressed, so a 3.32 change
      // added below it never re-triggered the modal.
      withDebounce(() => {
        setup({lastApprovedVersion: '3.23.0'});
        service.initChangesService();
      });

      expect(matDialog.open).toHaveBeenCalled();
    });

    it('stays closed once the user dismissed a version at least as new as the newest change', () => {
      withDebounce(() => {
        setup({lastApprovedVersion: '3.32.0'});
        service.initChangesService();
      });

      expect(matDialog.open).not.toHaveBeenCalled();
    });

    it('stays closed for a user created after every change', () => {
      withDebounce(() => {
        setup({createdInVersion: '3.32.0'});
        service.initChangesService();
      });

      expect(service.hasChanges()).toBe(false);
      expect(matDialog.open).not.toHaveBeenCalled();
    });
  });

  describe('the change the modal shows', () => {
    // The modal renders only the first change, so it must be the newest one the user hasn't dismissed.
    const openedChanges = () => (matDialog.open.mock.calls[0][1].data.changes as Change[]).map(change => change.version);

    it('drops a change the user already dismissed, so it is not shown under the newer title', () => {
      // Regression (DAG-20573): after dismissing 3.23 the popup was titled v3.32 but showed 3.23's text.
      withDebounce(() => {
        setup({lastApprovedVersion: '3.23.0'});
        service.initChangesService();
      });

      expect(openedChanges()).toEqual(['3.32.0']);
      expect(openedTitle()).toBe('IMPORTANT CHANGES IN v3.32.0');
    });

    it('puts the newest change first when older undismissed changes are listed before it', () => {
      setup({changes: [OLDER_CHANGE, NEWER_CHANGE]});
      service.initChangesService();

      service.showChangesModal();

      expect(openedChanges()).toEqual(['3.32.0', '3.23.0']);
    });
  });

  describe('filtering', () => {
    it('drops changes for features the user does not have', () => {
      setup({features: ['permissions'] as FeaturesEnum[]});
      service.initChangesService();

      service.showChangesModal();

      const changes = matDialog.open.mock.calls[0][1].data.changes as Change[];
      expect(changes.map(change => change.version)).toEqual(['3.23.0']);
    });

    it('drops changes that are not newer than the version the user was created in', () => {
      setup({createdInVersion: '3.30.0'});
      service.initChangesService();

      service.showChangesModal();

      const changes = matDialog.open.mock.calls[0][1].data.changes as Change[];
      expect(changes.map(change => change.version)).toEqual(['3.32.0']);
    });
  });
});
