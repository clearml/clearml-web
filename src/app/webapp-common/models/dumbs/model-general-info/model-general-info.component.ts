import {
  Component,
  computed,
  effect,
  inject,
  input,
  LOCALE_ID,
  output,
  viewChild
} from '@angular/core';
import {computedPrevious} from 'ngxtension/computed-previous';
import {get} from 'lodash-es';
import {SelectedModel} from '../../shared/models.model';
import {NA} from '~/app.constants';
import {TAGS} from '@common/tasks/tasks.constants';
import {formatDate} from '@angular/common';
import {MESSAGES_SEVERITY, TIME_FORMAT_STRING} from '@common/constants';
import {clickLinkSafely, UNSAFE_URL_MESSAGE} from '@common/shared/utils/safe-url';
import {addMessage} from '@common/core/actions/layout.actions';
import {Store} from '@ngrx/store';
import {activateModelEdit, cancelModelEdit} from '../../actions/models-info.actions';
import {AdminService} from '~/shared/services/admin.service';
import {getSignedUrl} from '@common/core/actions/common-auth.actions';
import {selectSignedUrl} from '@common/core/reducers/common-auth-reducer';
import {filter, map, take} from 'rxjs/operators';
import {InlineEditComponent} from '@common/shared/ui-components/inputs/inline-edit/inline-edit.component';
import {CopyClipboardComponent} from '@common/shared/ui-components/indicators/copy-clipboard/copy-clipboard.component';
import {LabeledRowComponent} from '@common/shared/ui-components/data/labeled-row/labeled-row.component';
import {RouterLink} from '@angular/router';
import {MatIconButton} from '@angular/material/button';
import {MatIconModule} from '@angular/material/icon';
import {NAPipe} from '@common/shared/pipes/na.pipe';
import {TooltipDirective} from '@common/shared/ui-components/indicators/tooltip/tooltip.directive';

interface ModelGeneralInfoKpi {
  label: string;
  value: string;
  downloadable?: boolean;
  href?: string;
  task?: string;
}

@Component({
  selector: 'sm-model-general-info',
  templateUrl: './model-general-info.component.html',
  styleUrls: ['./model-general-info.component.scss'],
  imports: [
    InlineEditComponent,
    CopyClipboardComponent,
    CopyClipboardComponent,
    LabeledRowComponent,
    LabeledRowComponent,
    MatIconModule,
    RouterLink,
    MatIconButton,
    NAPipe,
    TooltipDirective
  ]
})
export class ModelGeneralInfoComponent {
  private store = inject(Store);
  private adminService = inject(AdminService);
  private locale = inject(LOCALE_ID);

  protected description = viewChild(InlineEditComponent);

  editable = input<boolean>();
  projectId = input<string>();
  model = input<SelectedModel>();
  commentChanged = output<string>();

  private modelId = computed(() => this.model()?.id);
  private previousModelId = computedPrevious(this.modelId);

  protected isLocalFile = computed(() => this.adminService.isLocalFile(this.model()?.uri));

  protected isValidModelUrl = computed(() => this.adminService.isValidUri(this.model()?.uri));

  protected kpis = computed<ModelGeneralInfoKpi[]>(() => {
    const model = this.model();
    if (!model) {
      return [
        {label: 'CREATED AT', value: '-'},
        {label: 'UPDATED AT', value: '-'},
        {label: 'FRAMEWORK', value: '-'},
        {label: 'STATUS', value: '-'},
        {label: 'MODEL URL', value: '-'},
        {label: 'USER', value: '-'},
        {label: 'ARCHIVED', value: '-'},
        {label: 'PROJECT', value: '-'},
      ];
    }
    return [
      {label: 'CREATED AT', value: model.created ? (formatDate(model.created, TIME_FORMAT_STRING, this.locale)) : 'NA'},
      {label: 'UPDATED AT', value: model.last_update ? (formatDate(model.last_update, TIME_FORMAT_STRING, this.locale)) : 'NA'},
      {label: 'FRAMEWORK', value: model.framework || NA},
      {label: 'STATUS', value: (model.ready !== undefined) ? (model.ready ? 'Published' : 'Draft') : NA},
      {label: 'MODEL URL', value: model.uri || NA, downloadable: true},
      {label: 'USER', value: get(model, 'user.name', NA)},
      {label: 'ARCHIVED', value: model.system_tags?.includes(TAGS.HIDDEN) ? 'Yes' : 'No'},
      {label: 'PROJECT', value: get(model, 'project.name', NA)},
    ];
  });

  constructor() {
    effect(() => {
      if (this.previousModelId() !== this.modelId()) {
        this.description().inlineCanceled();
      }
    });
  }

  commentValueChanged(value: string) {
    this.commentChanged.emit(value);
  }

  public canShowModel() {
    return !!this.model() && !'Custom'.includes(this.model().framework);
  }

  editExperimentComment(edit: boolean) {
    edit && this.store.dispatch(activateModelEdit('ModelComment'));
  }

  cancelEdit() {
    this.store.dispatch(cancelModelEdit());
  }

  downloadModelClicked() {
    const url = this.model().uri;
    this.store.dispatch(getSignedUrl({url}));
    this.store.select(selectSignedUrl(url))
      .pipe(
        filter(signed => !!signed?.signed),
        map(({signed: signedUrl}) => signedUrl),
        take(1)
      ).subscribe(signed => {
      if (!clickLinkSafely(signed)) {
        this.store.dispatch(addMessage(MESSAGES_SEVERITY.WARN, UNSAFE_URL_MESSAGE));
      }
    });
  }
}
