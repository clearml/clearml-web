import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideMockStore } from '@ngrx/store/testing';
import { StoreModule } from '@ngrx/store';
import { EffectsModule } from '@ngrx/effects';
import { ApiEventsService } from '~/business-logic/api-services/events.service';
import { ApiProjectsService } from '~/business-logic/api-services/projects.service';
import { ActivatedRoute} from '@angular/router';
import { ApiTasksService } from '~/business-logic/api-services/tasks.service';
import { EMPTY, of } from 'rxjs';
import { CommonExperimentsInfoEffects } from '@common/experiments/effects/common-experiments-info.effects';
import { initUsers } from '@common/core/reducers/users-reducer';
import { initViewState } from '@common/core/reducers/view.reducer';
import { initRootProjects } from '@common/core/reducers/projects.reducer';
import { searchInitState } from '@common/common-search/common-search.reducer';
import { ColorHashService } from '@common/shared/services/color-hash/color-hash.service';
import { experimentsViewInitialState } from '@common/experiments/reducers/experiments-view.reducer';
import { experimentOutputInitState } from '@common/experiments/reducers/experiment-output.reducer';

import { OpenDatasetVersionsComponent } from './open-dataset-versions.component';

describe('SimpleDatasetVersionsComponent', () => {
  let component: OpenDatasetVersionsComponent;
  let fixture: ComponentFixture<OpenDatasetVersionsComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        OpenDatasetVersionsComponent,
        StoreModule.forRoot({}),
        EffectsModule.forRoot([])
      ],
      providers: [
        provideMockStore({
          initialState: {
            rootProjects: initRootProjects,
            commonSearch: searchInitState,
            users: initUsers,
            views: initViewState,
            experiments: {
              view: experimentsViewInitialState,
              output: experimentOutputInitState
            }
          }
        }),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
                params: { projectId: 'test' },
                queryParams: {},
                data: {},
                firstChild: { firstChild: { routeConfig: { path: '' } } }
            },
            parent: {
                snapshot: { params: { projectId: 'test' } }
            }
          }
        },
        { provide: ApiEventsService, useValue: {} },
        { provide: ApiProjectsService, useValue: {} },
        { provide: ApiTasksService, useValue: { tasksGetAllEx: () => of({ tasks: [] }) } },
        { provide: CommonExperimentsInfoEffects, useValue: { getExperimentInfo$: EMPTY } },
        ColorHashService
      ]
    })
    .compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(OpenDatasetVersionsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
