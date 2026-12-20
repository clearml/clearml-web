import {ComponentFixture, TestBed} from '@angular/core/testing';
import {MAT_DIALOG_DATA, MatDialogRef} from '@angular/material/dialog';

import {RenameDialogComponent, RenameDialogConfig} from './rename-dialog.component';

describe('RenameDialogComponent', () => {
  let component: RenameDialogComponent;
  let fixture: ComponentFixture<RenameDialogComponent>;

  const data = {name: 'a name', header: 'RENAME', minLength: 3} as RenameDialogConfig;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RenameDialogComponent],
      providers: [
        {provide: MatDialogRef, useValue: {close: (): void => undefined}},
        {provide: MAT_DIALOG_DATA, useValue: data}
      ]
    })
      .compileComponents();

    fixture = TestBed.createComponent(RenameDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
