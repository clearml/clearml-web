import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideMockStore } from '@ngrx/store/testing';

import { ExperimentOperationsLogComponent } from './experiment-operations-log.component';
import {ISmCol} from '@common/shared/ui-components/data/table/table.consts';
import {
  TasksGetOperationsLogResponseOperations
} from '~/business-logic/model/tasks/tasksGetOperationsLogResponseOperations';

describe('ExperimentOperationsLogComponent', () => {
  let component: ExperimentOperationsLogComponent;
  let fixture: ComponentFixture<ExperimentOperationsLogComponent>;

  const statusRow = {id: 'r1', operation: 'queued'} as TasksGetOperationsLogResponseOperations;
  const updateRow = {id: 'u1', operation: 'orchestration'} as TasksGetOperationsLogResponseOperations;
  const operationHeader = () =>
    (component as unknown as {columns: () => ISmCol[]}).columns().find(col => col.id === 'operation').header;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ExperimentOperationsLogComponent],
      providers: [provideMockStore({})]
    });
    fixture = TestBed.createComponent(ExperimentOperationsLogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('heads the status column "New status", so that downloads keep their header', () => {
    fixture.componentRef.setInput('lines', [statusRow]);
    fixture.componentRef.setInput('updateOperations', {orchestration: 'Orchestration update'});
    expect(operationHeader()).toBe('New status');
  });

  it('heads it "Event" while an update row is shown', () => {
    fixture.componentRef.setInput('lines', [updateRow, statusRow]);
    fixture.componentRef.setInput('updateOperations', {orchestration: 'Orchestration update'});
    expect(operationHeader()).toBe('Event');
  });

  it('has no update rows of its own', () => {
    fixture.componentRef.setInput('lines', [updateRow, statusRow]);
    expect(operationHeader()).toBe('New status');
  });
});
