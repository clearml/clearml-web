import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideMockStore } from '@ngrx/store/testing';
import { ActivatedRoute } from '@angular/router';
import { ApiTasksService } from '~/business-logic/api-services/tasks.service';

import { experimentOutputInitState } from '@common/experiments/reducers/experiment-output.reducer';
import { experimentsViewInitialState } from '@common/experiments/reducers/experiments-view.reducer';
import { initialState as experimentInfoInitialState } from '~/features/experiments/reducers/experiment-info.reducer';

import { ModelInfoPlotsComponent } from './model-info-plots.component';

describe('ModelInfoPlotComponent', () => {
  let component: ModelInfoPlotsComponent;
  let fixture: ComponentFixture<ModelInfoPlotsComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ModelInfoPlotsComponent],
      providers: [
        provideMockStore({
          initialState: {
            experiments: {view: experimentsViewInitialState, info: experimentInfoInitialState, output: experimentOutputInitState},
            models: {info: {}, view: {}},
            router: {params: {modelId: 'model-1'}},
            rootProjects: {selectedProject: null},
            views: {plotlyReady: false},
            experimentsCompare: {charts: {}}
          }
        }),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { params: {}, queryParams: {}, data: {}, routeConfig: { data: {} } }
          }
        },
        { provide: ApiTasksService, useValue: {} }
      ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ModelInfoPlotsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
