import {MAT_AUTOCOMPLETE_SCROLL_STRATEGY} from '@angular/material/autocomplete';
import {Overlay} from '@angular/cdk/overlay';
import {experimentSharedProviders} from '~/features/experiments/shared/experiment-shared.config';
import {selectModelProviders} from '@common/select-model/select-model.providers';
import {debugImagesProviders} from '@common/debug-images/debug-images.providers';
import {commonDeleteDialogProviders} from '@common/shared/entity-page/entity-delete/common-delete-dialog.providers';
import {AdminService} from '~/shared/services/admin.service';
import {scrollFactory} from '@common/shared/utils/scroll-factory';

export const experimentsProviders = [
  AdminService,
  {provide: MAT_AUTOCOMPLETE_SCROLL_STRATEGY, useFactory: scrollFactory, deps: [Overlay]},
  ...experimentSharedProviders,
  ...selectModelProviders,
  ...debugImagesProviders,
  ...commonDeleteDialogProviders
];
