import {ChangeDetectorRef, Component, computed, effect, inject, input, signal} from '@angular/core';
import {CredentialsSettingsActions} from '~/features/settings/settings.actions';
import {Store} from '@ngrx/store';
import {Actions, ofType} from '@ngrx/effects';
import {selectCredentials} from '~/features/settings/settings.selectors';
import {UpperCasePipe} from '@angular/common';
import {MatFormFieldModule} from '@angular/material/form-field';
import {MatCheckboxModule} from '@angular/material/checkbox';
import {FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators} from '@angular/forms';
import {MatInputModule} from '@angular/material/input';
import {AzureStorageCredentialsComponent} from '@common/settings/storage-credentials/azure-storage-credentials/azure-storage-credentials.component';
import {GoogleStorageCredentialsComponent} from '@common/settings/storage-credentials/google-storage-credentials/google-storage-credentials.component';
import {AwsStorageCredentialsComponent} from '@common/settings/storage-credentials/aws-storage-credentials/aws-storage-credentials.component';
import {MatButton, MatIconButton} from '@angular/material/button';
import {MatIcon} from '@angular/material/icon';
import {MatProgressSpinner} from '@angular/material/progress-spinner';
import {take} from 'rxjs/operators';
import {ActivatedRoute} from '@angular/router';
import {ConfigurationService} from '@common/shared/services/configuration.service';

@Component({
    selector: 'sm-storage-credentials',
    templateUrl: './storage-credentials.component.html',
    styleUrl: './storage-credentials.component.scss',
    imports: [
        MatFormFieldModule,
        MatCheckboxModule,
        MatInputModule,
        ReactiveFormsModule,
        AzureStorageCredentialsComponent,
        GoogleStorageCredentialsComponent,
        AwsStorageCredentialsComponent,
        UpperCasePipe,
        MatIconButton,
        MatIcon,
        MatButton,
        MatProgressSpinner,
    ]
})
export class StorageCredentialsComponent {

  private store = inject(Store);
  private actions$ = inject(Actions);
  private fb = inject(FormBuilder);
  private cdr = inject(ChangeDetectorRef);
  private route = inject(ActivatedRoute);
  protected config = inject(ConfigurationService);
  scope = input<'tenant' | 'user'>(undefined);
  protected resolvedScope = computed(() => this.scope() ?? this.route.snapshot.data['scope'] ?? 'user');
  protected credentials = this.store.selectSignal(selectCredentials);
  protected selectedStorage = signal<'google' | 'azure' | 'aws'>(null);
  protected saving = signal(false);
  protected saved = signal(false);

  storageForm = this.fb.group({
    aws: this.fb.group({
      key: '',
      secret: '',
      region: '',
      token: '',
      use_credentials_chain: false,
      buckets: this.fb.array([])
    }),
    google: this.fb.group({
      project: '',
      credentials_json: '',
      buckets: this.fb.array([])
    }),
    azure: this.fb.group({
      containers: this.fb.array([])
    })
  });

  constructor() {
    effect(() => {
      this.store.dispatch(CredentialsSettingsActions.getCredentials({scope: this.resolvedScope()}));
    });

    effect(() => {
      if (this.credentials()) {
        this.patchForm();
      }
    });
  }

  private patchForm() {
    const creds = this.credentials();
    if (!creds) {
      return;
    }
    this.storageForm.patchValue(creds);
    this.awsBuckets.clear({emitEvent: false});
    creds.aws.buckets.forEach(bucket => {
      this.awsBuckets.push(this.createAwsBucket(bucket as unknown as Record<string, unknown>));
    });
    this.googleBuckets.clear({emitEvent: false});
    creds.google.buckets.forEach(bucket => {
      this.googleBuckets.push(this.createGoogleBucket(bucket as unknown as Record<string, unknown>));
    });
    this.azureContainers.clear({emitEvent: false});
    creds.azure.containers.forEach(bucket => {
      this.azureContainers.push(this.createAzureContainer(bucket as unknown as Record<string, unknown>));
    });
    this.cdr.markForCheck();
  }

  createAwsBucket(data: Record<string, unknown>): FormGroup {
    return this.fb.group({
      bucket: data.bucket,
      // subdir: data.subdir,
      host: data.host,
      key: data.key,
      secret: data.secret,
      token: data.token,
      // multipart: true,
      // acl: data.acl,
      secure: data.secure,
      region: data.region,
      verify: data.verify,
      use_credentials_chain: data.use_credentials_chain
    });
  }

  createGoogleBucket(data: Record<string, unknown>): FormGroup {
    return this.fb.group({
      project: data.project,
      bucket: data.bucket,
      // subdir: data.subdir,
      credentials_json: [data.credentials_json, Validators.required]
    });
  }

  createAzureContainer(data: Record<string, unknown>): FormGroup {
    return this.fb.group({
      account_name: data.account_name,
      account_key: data.account_key,
      container_name: data.container_name
    });
  }

  get awsBuckets(): FormArray {
    return this.storageForm.get('aws.buckets') as FormArray;
  }

  get googleBuckets(): FormArray {
    return this.storageForm.get('google.buckets') as FormArray;
  }

  get azureContainers(): FormArray {
    return this.storageForm.get('azure.containers') as FormArray;
  }

  onSubmit(): void {
    this.store.dispatch(CredentialsSettingsActions.updateCredentials({credentials: this.storageForm.value, scope: this.resolvedScope()}));
  }

  save() {
    this.saving.set(true);
    this.actions$.pipe(
      ofType(CredentialsSettingsActions.setCredentials),
      take(1)
    ).subscribe(() => {
      this.saving.set(false);
      this.saved.set(true);
      setTimeout(() => {
        this.storageForm.markAsPristine();
        this.saved.set(false);
      }, 1000);
    });
    this.store.dispatch(CredentialsSettingsActions.updateCredentials({credentials: this.storageForm.value, scope: this.resolvedScope()}));
  }

  cancelChanges() {
    this.patchForm();
    this.storageForm.markAsPristine();
  }
}
