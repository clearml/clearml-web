import {
  Component, computed, effect, inject,
  input, output, signal
} from '@angular/core';
import {ApiProjectsService} from '~/business-logic/api-services/projects.service';
import {Project} from '~/business-logic/model/projects/project';
import {AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators} from '@angular/forms';
import {rootProjectsPageSize} from '@common/constants';
import {MatInputModule} from '@angular/material/input';
import {StringIncludedInArrayPipe} from '@common/shared/pipes/string-included-in-array.pipe';
import {MatProgressSpinnerModule} from '@angular/material/progress-spinner';
import {uniqueProjectValidator} from '@common/shared/project-dialog/unique-project.validator';
import {
  PaginatedEntitySelectorComponent
} from '@common/shared/components/paginated-entity-selector/paginated-entity-selector.component';
import {takeUntilDestroyed, toSignal} from '@angular/core/rxjs-interop';
import {outputDestinationValidator} from '@common/shared/project-dialog/output-destination.validator';
import {MatButton} from '@angular/material/button';
import {MatError} from '@angular/material/form-field';
import {MatCheckbox, MatCheckboxChange} from '@angular/material/checkbox';
import {minLengthTrimmed} from '@common/shared/validators/minLengthTrimmed';
import {isReservedTopLevelProjectName} from '@common/shared/utils/home-project';

export interface NewProjectResults {
  name?: string;
  description?: string;
  default_output_destination?: string;
  system_tags?: string[];
  parent?: string;
}

@Component({
  selector: 'sm-create-new-project-form',
  templateUrl: './create-new-project-form.component.html',
  styleUrls: ['./create-new-project-form.component.scss'],
  imports: [
    MatInputModule,
    StringIncludedInArrayPipe,
    MatProgressSpinnerModule,
    PaginatedEntitySelectorComponent,
    ReactiveFormsModule,
    MatButton,
    MatError,
    MatCheckbox
  ]
})
export class CreateNewProjectFormComponent {
  private readonly projectsApi = inject(ApiProjectsService);
  private readonly formBuilder = inject(FormBuilder);

  public readonly projectsRoot = 'Projects root';
  // kept out of projectForm: the form value is sent to projects.create as is
  protected readonly allowNonStandardBucket = signal(false);

  projectForm = this.formBuilder.group({
    name: ['', [Validators.required, minLengthTrimmed(1), (control: AbstractControl) => this.reservedNameValidator(control)]],
    description: [''],
    default_output_destination: [null as string, [outputDestinationValidator(this.allowNonStandardBucket)]],
    system_tags: [[]],
    parent: [null as string, [Validators.required]]
  }, {asyncValidators: [uniqueProjectValidator(this.projectsApi)], updateOn: 'change'});

  public loading: boolean;
  public noMoreOptions: boolean;
  private initiated: boolean;
  private previousLength: number | undefined;


  baseProject = input<Project>();
  private projectValue = toSignal(this.projectForm.controls.parent.valueChanges);
  projects = input<Project[]>();
  protected rootFiltered = computed(() => !this.projectsRoot.includes(this.projectValue()) && this.projectsRoot === this.baseProject()?.name);
  protected allProjects = computed(() => ([
    ...(!this.projects() || this.rootFiltered() || this.baseProject()?.id === null ? [] : [{
      name: this.projectsRoot,
      id: '999999999999999'
    }]),
    ...(this.baseProject() && !this.projectForm.controls.parent.value ? [this.baseProject()] : []),
    ...this.projects() ?? []
  ]));
  protected projectsNames = computed(() => [...this.allProjects().map(project => project.name), ...this.baseProject() ? [this.baseProject().name] : []]);

  filterSearchChanged = output<{
    value: string;
    loadMore?: boolean;
  }>();
  projectCreated = output<NewProjectResults>();


  constructor() {
    effect(() => {
      const projectsCount = this.projects()?.length;
      this.loading = false;
      this.noMoreOptions = projectsCount === this.previousLength || projectsCount < rootProjectsPageSize;
      this.previousLength = projectsCount;

      if (this.projectForm.controls.parent.value === null && !this.initiated && (!this.baseProject() || projectsCount > 0)) {
        this.projectForm.controls.parent.patchValue(this.baseProject()?.name ?? this.projectsRoot);
        this.initiated = true;
      }
    });

    this.projectForm.controls.parent.valueChanges
      .pipe(
        takeUntilDestroyed()
      )
      .subscribe(() => {
        if (this.projectForm.controls.name.value.length > 0) {
          this.projectForm.controls.name.updateValueAndValidity()
        }
      });
  }

  /**
   * 'Home' and 'Home (...)' are reserved for the users' Home projects at the top level (DAG-20977); the
   * server refuses them there with project_name_reserved. Re-checked when the parent changes.
   */
  private reservedNameValidator(control: AbstractControl): ValidationErrors | null {
    const parent = this.projectForm?.controls.parent.value;
    const topLevel = !parent || parent === this.projectsRoot;
    return topLevel && isReservedTopLevelProjectName(control.value) ? {reservedName: true} : null;
  }

  toggleNonStandardBucket(event: MatCheckboxChange) {
    this.allowNonStandardBucket.set(event.checked);
    // show the outcome at once, even if the field itself was never touched
    this.projectForm.controls.default_output_destination.markAsTouched();
    this.projectForm.controls.default_output_destination.updateValueAndValidity();
  }

  send() {
    this.projectCreated.emit({
      ...this.projectForm.value,
      ...(this.projectForm.controls.default_output_destination.value === '' && {default_output_destination: null})
    });
  }

  loadMore(searchString: string, loadMore: boolean) {
    this.loading = true;
    const value = (searchString !== this.projectsRoot ? searchString : '') ?? '';
    this.filterSearchChanged.emit({value, loadMore});
  }
}

