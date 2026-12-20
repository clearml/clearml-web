import {ComponentFixture, TestBed} from '@angular/core/testing';
import {MockStore, provideMockStore} from '@ngrx/store/testing';
import {MatDialog} from '@angular/material/dialog';
import {provideRouter} from '@angular/router';
import {of} from 'rxjs';

import {ApiQueuesService} from '~/business-logic/api-services/queues.service';
import {ApiTasksService} from '~/business-logic/api-services/tasks.service';
import {ColorHashService} from '@common/shared/services/color-hash/color-hash.service';
import {ISelectedExperiment} from '~/features/experiments/shared/experiment-info.model';
import {TaskStatusEnum} from '~/business-logic/model/tasks/taskStatusEnum';
import {resetOutput} from '@common/experiments/actions/common-experiment-output.actions';
import {experimentUpdatedSuccessfully} from '@common/experiments/actions/common-experiments-info.actions';
import {resetDebugImages} from '@common/debug-images/debug-images-actions';

import {ExperimentMenuComponent} from './experiment-menu.component';

const task = (id: string) => ({
  id,
  name: id,
  status: TaskStatusEnum.Completed,
  system_tags: [],
  tags: [],
  project: {id: 'project-1'},
  // a company id keeps isReadOnly() false, so selectionDisabledReset() keeps the task
  company: {id: 'company-1'}
}) as unknown as ISelectedExperiment;

describe('ExperimentMenuComponent resetPopup', () => {
  let component: ExperimentMenuComponent;
  let fixture: ComponentFixture<ExperimentMenuComponent>;
  let dispatched: {type: string; id?: string}[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ExperimentMenuComponent],
      providers: [
        provideMockStore({initialState: {rootProjects: {selectedProject: {id: 'project-1'}}}}),
        provideRouter([]),
        {provide: MatDialog, useValue: {open: () => ({afterClosed: () => of(true)})}},
        {provide: ApiQueuesService, useValue: {}},
        {provide: ApiTasksService, useValue: {}},
        {provide: ColorHashService, useValue: {}}
      ]
    }).compileComponents();

    const store = TestBed.inject(MockStore);
    dispatched = [];
    vi.spyOn(store, 'dispatch').mockImplementation(((action: {type: string}) => {
      dispatched.push(action);
    }) as never);

    fixture = TestBed.createComponent(ExperimentMenuComponent);
    component = fixture.componentInstance;
  });

  const types = () => dispatched.map(action => action.type);

  // DAG-20264: reset_many deletes the run's events, so the panes showing them have to be dropped
  // and re-read. Keyed off the task the info panel shows, not the row the menu was opened on.
  it('drops and re-reads the output panes when the shown task is the one being reset', () => {
    fixture.componentRef.setInput('experiment', task('task-1'));
    fixture.componentRef.setInput('selectedExperiment', task('task-1'));
    fixture.componentRef.setInput('activateFromMenuButton', true);

    component.resetPopup();

    expect(types()).toContain(resetOutput.type);
    expect(types()).toContain(resetDebugImages.type);
    expect(dispatched.find(action => action.type === experimentUpdatedSuccessfully.type)?.id).toBe('task-1');
  });

  // Before the fix resetOutput() was dispatched unconditionally, so resetting some other row
  // wiped the console/scalars/plots of the task still on screen.
  it('leaves the output panes alone when another task is the one being reset', () => {
    fixture.componentRef.setInput('experiment', task('task-2'));
    fixture.componentRef.setInput('selectedExperiment', task('task-1'));
    fixture.componentRef.setInput('activateFromMenuButton', false);
    fixture.componentRef.setInput('useCurrentEntity', true);
    fixture.componentRef.setInput('tableMode', false);

    component.resetPopup();

    expect(types()).not.toContain(resetOutput.type);
    expect(types()).not.toContain(resetDebugImages.type);
    expect(types()).not.toContain(experimentUpdatedSuccessfully.type);
  });

  // ...and it refreshed experiment() - the right-clicked row - which pulled a third task's info
  // into the panel when a multi-row selection was reset.
  it('refreshes the shown task, not the row the menu was opened on', () => {
    fixture.componentRef.setInput('experiment', task('task-2'));
    fixture.componentRef.setInput('selectedExperiment', task('task-1'));
    fixture.componentRef.setInput('selectedExperiments', [task('task-1'), task('task-2')]);
    fixture.componentRef.setInput('activateFromMenuButton', false);
    fixture.componentRef.setInput('useCurrentEntity', false);
    fixture.componentRef.setInput('tableMode', false);

    component.resetPopup();

    expect(dispatched.find(action => action.type === experimentUpdatedSuccessfully.type)?.id).toBe('task-1');
  });
});
