import {ComponentFixture, TestBed} from '@angular/core/testing';
import {of} from 'rxjs';
import {ApiProjectsService} from '~/business-logic/api-services/projects.service';
import {Project} from '~/business-logic/model/projects/project';
import {EditProjectFormComponent} from './edit-project-form.component';

describe('EditProjectFormComponent - non-standard bucket names', () => {
  let fixture: ComponentFixture<EditProjectFormComponent>;
  let component: EditProjectFormComponent;

  const checkbox = () => fixture.nativeElement.querySelector('[data-id="allowNonStandardBucketCheckbox"] input') as HTMLInputElement;
  const destination = () => component.projectForm.controls.default_output_destination;

  const setup = async (project: Partial<Project>, readOnly = false) => {
    await TestBed.configureTestingModule({
      imports: [EditProjectFormComponent],
      providers: [{provide: ApiProjectsService, useValue: {projectsGetAllEx: () => of({projects: []})}}]
    }).compileComponents();
    fixture = TestBed.createComponent(EditProjectFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('project', {id: 'p1', name: 'proj', basename: 'proj', ...project});
    fixture.componentRef.setInput('isReadOnly', readOnly);
    fixture.detectChanges();
    await fixture.whenStable();
  };

  it('opens unchecked for a standard destination', async () => {
    await setup({default_output_destination: 's3://my-bucket/path'});
    expect(checkbox().checked).toBe(false);
    expect(destination().valid).toBe(true);
  });

  it('opens checked and valid for a saved non-standard bucket', async () => {
    await setup({default_output_destination: 's3://data_mlplat_entrypoint/path'});
    expect(checkbox().checked).toBe(true);
    expect(destination().valid).toBe(true);
  });

  it('revalidates on toggle without resetting the value or reporting an edit', async () => {
    await setup({default_output_destination: 's3://my-bucket/path'});
    const emitted = vi.fn();
    component.projectUpdated.subscribe(emitted);

    destination().setValue('s3://data_mlplat_entrypoint/path');
    expect(destination().errors).toEqual(expect.objectContaining({nonStandardBucket: true}));
    emitted.mockClear();

    checkbox().click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(checkbox().checked).toBe(true);
    expect(destination().touched).toBe(true);
    expect(destination().value).toBe('s3://data_mlplat_entrypoint/path');
    expect(destination().valid).toBe(true);
    expect(emitted).not.toHaveBeenCalled();

    checkbox().click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(destination().errors).toEqual(expect.objectContaining({nonStandardBucket: true}));
  });

  it('shows the error of a saved destination as soon as the box is turned off', async () => {
    await setup({default_output_destination: 's3://data_mlplat_entrypoint/path'});
    checkbox().click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('[data-id="projectOutputDestinationError"]')?.textContent)
      .toContain('Non-standard bucket name');
  });

  it('disables the checkbox for a read-only project', async () => {
    await setup({default_output_destination: 's3://my-bucket/path'}, true);
    expect(checkbox().disabled).toBe(true);
  });
});
