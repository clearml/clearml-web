import {TestBed} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {provideMockActions} from '@ngrx/effects/testing';
import {provideMockStore} from '@ngrx/store/testing';
import {Subject} from 'rxjs';
import {vi} from 'vitest';
import {CommonExperimentsInfoEffects} from './common-experiments-info.effects';
import * as commonInfoActions from '../actions/common-experiments-info.actions';
import {addMessage} from '../../core/actions/layout.actions';
import {MESSAGES_SEVERITY} from '@common/constants';
import {UNSAFE_URL_MESSAGE} from '@common/shared/utils/safe-url';
import {selectActiveWorkspace} from '@common/core/reducers/users-reducer';
import {ApiTasksService} from '~/business-logic/api-services/tasks.service';
import {ExperimentReverterService} from '~/features/experiments/shared/services/experiment-reverter.service';
import {ExperimentConverterService} from '~/features/experiments/shared/services/experiment-converter.service';
import {CommonExperimentReverterService} from '../shared/services/common-experiment-reverter.service';
import {RefreshService} from '@common/core/services/refresh.service';
import {UserPreferences} from '@common/user-preferences';

describe('CommonExperimentsInfoEffects', () => {
  let effects: CommonExperimentsInfoEffects;
  let actions$: Subject<Action>;
  let clickSpy: ReturnType<typeof vi.spyOn>;

  type Action = ReturnType<
    | typeof commonInfoActions.downloadArtifacts
    | typeof commonInfoActions.downloadFailed
  >;

  const nextTick = () => new Promise(resolve => setTimeout(resolve));

  beforeEach(() => {
    actions$ = new Subject<Action>();

    TestBed.configureTestingModule({
      providers: [
        CommonExperimentsInfoEffects,
        provideMockActions(() => actions$),
        provideMockStore({
          selectors: [{selector: selectActiveWorkspace, value: {id: 'workspace-1'}}]
        }),
        provideRouter([]),
        {provide: ApiTasksService, useValue: {}},
        {provide: ExperimentReverterService, useValue: {}},
        {provide: ExperimentConverterService, useValue: {}},
        {provide: CommonExperimentReverterService, useValue: {}},
        {provide: RefreshService, useValue: {}},
        {provide: UserPreferences, useValue: {}}
      ]
    });

    effects = TestBed.inject(CommonExperimentsInfoEffects);
    clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe('downloadArtifact (direct-navigation / broken-link detection)', () => {
    it('skips the download and reports a failure when the HEAD probe finds a broken link', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ok: false, status: 404}));
      const emitted: Action[] = [];
      const sub = effects.downloadArtifact.subscribe(action => emitted.push(action as Action));

      actions$.next(commonInfoActions.downloadArtifacts({url: 'https://files.example.com/missing.pt'}));
      await nextTick();

      expect(clickSpy).not.toHaveBeenCalled();
      expect(emitted).toEqual([commonInfoActions.downloadFailed()]);
      sub.unsubscribe();
    });

    it('proceeds with the download when the HEAD probe succeeds', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ok: true, status: 200}));
      const emitted: Action[] = [];
      const sub = effects.downloadArtifact.subscribe(action => emitted.push(action as Action));

      actions$.next(commonInfoActions.downloadArtifacts({url: 'https://files.example.com/model.pt'}));
      await nextTick();

      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(emitted).toEqual([commonInfoActions.downloadSuccess()]);
      sub.unsubscribe();
    });

    it('falls back to the direct download when the HEAD probe itself fails (network/CORS)', async () => {
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
      const emitted: Action[] = [];
      const sub = effects.downloadArtifact.subscribe(action => emitted.push(action as Action));

      actions$.next(commonInfoActions.downloadArtifacts({url: 'https://files.example.com/model.pt'}));
      await nextTick();

      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(emitted).toEqual([commonInfoActions.downloadSuccess()]);
      sub.unsubscribe();
    });

    it('keeps handling downloads after a failed one', async () => {
      const fetchMock = vi.fn()
        .mockResolvedValueOnce({ok: false, status: 404})
        .mockResolvedValue({ok: true, status: 200});
      vi.stubGlobal('fetch', fetchMock);
      const emitted: Action[] = [];
      const sub = effects.downloadArtifact.subscribe(action => emitted.push(action as Action));

      actions$.next(commonInfoActions.downloadArtifacts({url: 'https://files.example.com/missing.pt'}));
      await nextTick();
      actions$.next(commonInfoActions.downloadArtifacts({url: 'https://files.example.com/model.pt'}));
      await nextTick();

      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(emitted).toEqual([commonInfoActions.downloadFailed(), commonInfoActions.downloadSuccess()]);
      sub.unsubscribe();
    });

    it.each([
      ['javascript:alert(document.domain)', false],
      ['JavaScript:alert(1)', false],
      ['data:text/html,<script>alert(1)</script>', true]
    ])('never fetches or navigates to a user-written %s URL', async (url, inMemory) => {
      const fetchMock = vi.fn().mockResolvedValue({ok: true, status: 200});
      vi.stubGlobal('fetch', fetchMock);
      const emitted: unknown[] = [];
      const sub = effects.downloadArtifact.subscribe(action => emitted.push(action));

      actions$.next(commonInfoActions.downloadArtifacts({url, inMemory}));
      await nextTick();

      expect(fetchMock).not.toHaveBeenCalled();
      expect(clickSpy).not.toHaveBeenCalled();
      expect(emitted).toEqual([addMessage(MESSAGES_SEVERITY.WARN, UNSAFE_URL_MESSAGE)]);
      sub.unsubscribe();
    });
  });

  describe('downloadArtifactFailed', () => {
    it('surfaces an error message to the user', async () => {
      const emitted: unknown[] = [];
      const sub = effects.downloadArtifactFailed.subscribe(action => emitted.push(action));

      actions$.next(commonInfoActions.downloadFailed());
      await nextTick();

      expect(emitted).toEqual([
        addMessage(MESSAGES_SEVERITY.ERROR, 'Failed to download file - the link may be broken or the file no longer exists')
      ]);
      sub.unsubscribe();
    });
  });
});
