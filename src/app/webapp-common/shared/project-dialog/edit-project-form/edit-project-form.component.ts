import {Component, computed, effect, EventEmitter, inject, input, Output, signal} from '@angular/core';
import {ApiProjectsService} from '~/business-logic/api-services/projects.service';
import {Project} from '~/business-logic/model/projects/project';
import {FormBuilder, ReactiveFormsModule, Validators} from '@angular/forms';
import {MatInputModule} from '@angular/material/input';
import {MatProgressSpinnerModule} from '@angular/material/progress-spinner';
import {uniqueProjectValidator} from '@common/shared/project-dialog/unique-project.validator';
import {
  needsNonStandardBucket,
  outputDestinationValidator
} from '@common/shared/project-dialog/output-destination.validator';
import {ProjectLocationPipe} from '@common/shared/pipes/project-location.pipe';
import {toSignal} from '@angular/core/rxjs-interop';
import {debounceTime, skip} from 'rxjs/operators';
import {MatError} from '@angular/material/form-field';
import {MatCheckbox, MatCheckboxChange} from '@angular/material/checkbox';
import {minLengthTrimmed} from '@common/shared/validators/minLengthTrimmed';
import {isHomeProject} from '@common/shared/utils/home-project';


@Component({
    selector: 'sm-edit-project-form',
    templateUrl: './edit-project-form.component.html',
    styleUrls: ['./edit-project-form.component.scss'],
    imports: [
        MatError,
        MatCheckbox,
        MatInputModule,
        MatProgressSpinnerModule,
        ReactiveFormsModule
    ]
})
export class EditProjectFormComponent {
  private readonly projectsApi = inject(ApiProjectsService);
  private readonly formBuilder = inject(FormBuilder);

  public readonly projectsRoot = 'Projects root';
  // kept out of projectForm: it is not a project field and must not count as an edit
  protected readonly allowNonStandardBucket = signal(false);

  projectForm = this.formBuilder.group({
    name: ['', [Validators.required, minLengthTrimmed(1), Validators.pattern(/^[^\/]*$/)]],
    parent: [{value: null as string, disabled: true}],
    default_output_destination: [{value: null as string, disabled: false}, [outputDestinationValidator(this.allowNonStandardBucket)]],
    system_tags: [[]]
  });

  public loading: boolean;
  public noMoreOptions: boolean;

  valueChanges = toSignal(this.projectForm.valueChanges.pipe(debounceTime(300),skip(1)));
  project = input<Project>();
  isReadOnly = input<boolean>(false);
  protected readonly home = computed(() => isHomeProject(this.project()));
  parentProjectPath = computed(() => {
    return new ProjectLocationPipe().transform(this.project()?.name)
  });

  @Output() projectUpdated = new EventEmitter();
  @Output() cancelClicked = new EventEmitter();


  constructor() {
    effect(() => {
      if (this.project()) {
        this.projectForm.setAsyncValidators([uniqueProjectValidator(this.projectsApi, this.project().name)]);
      }
    });

    effect(() => {
      this.projectForm.controls.name.setValue(this.project()?.basename ?? '');
      this.projectForm.controls.parent.setValue(this.parentProjectPath());
      // a destination saved with a non-standard bucket name opens with the box already checked
      this.allowNonStandardBucket.set(needsNonStandardBucket(this.project()?.default_output_destination));
      this.projectForm.controls.default_output_destination.setValue(this.project()?.default_output_destination);
      if (this.isReadOnly()) {
        this.projectForm.disable();
      } else {
        this.projectForm.enable();
        this.projectForm.controls.parent.disable();
        // a Home keeps its name (DAG-20977); the server takes it back unchanged
        if (this.home()) {
          this.projectForm.controls.name.disable();
        }
      }
    });

    effect(() => {
      if (this.valueChanges()) {
        this.projectUpdated.emit({
          ...this.projectForm.getRawValue(),
          ...(this.projectForm.controls.default_output_destination.value === '' && {default_output_destination: null})
        })
      }
    });
  }

  toggleNonStandardBucket(event: MatCheckboxChange) {
    this.allowNonStandardBucket.set(event.checked);
    // show the outcome at once, even if the field itself was never touched (e.g. a saved destination)
    this.projectForm.controls.default_output_destination.markAsTouched();
    // revalidate only: emitting would report the project as edited
    this.projectForm.controls.default_output_destination.updateValueAndValidity({emitEvent: false});
  }

  send() {
    this.projectUpdated.emit({
      ...this.projectForm.getRawValue(),
      ...(this.projectForm.controls.default_output_destination.value === '' && {default_output_destination: null})
    });
  }
}

