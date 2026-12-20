import {Component, computed, inject, Signal} from '@angular/core';
import {NA} from '~/app.constants';
import {Store} from '@ngrx/store';
import {DurationPipe} from '@common/shared/pipes/duration.pipe';
import {servingFeature} from '@common/serving/serving.reducer';
import {fileSizeConfigStorage, FileSizePipe} from '@common/shared/pipes/filesize.pipe';
import {CopyClipboardComponent} from '@common/shared/ui-components/indicators/copy-clipboard/copy-clipboard.component';
import {LabeledRowComponent} from '@common/shared/ui-components/data/labeled-row/labeled-row.component';
import {ContainerInfo} from '~/business-logic/model/serving/containerInfo';

@Component({
  selector: 'sm-serving-loading-info',
  templateUrl: './serving-loading-info.component.html',
  styleUrls: ['./serving-loading-info.component.scss'],
  imports: [
    CopyClipboardComponent,
    LabeledRowComponent,
  ]
})
export class ServingLoadingInfoComponent {
  private store = inject(Store);

  private duration = new DurationPipe();
  private fileSize = new FileSizePipe();
  endpoint = this.store.selectSignal(servingFeature.selectSelectedEndpoint) as Signal<ContainerInfo>;

  kpis: Signal<{ label: string; value: string; href?: string }[]> = computed(() => {
    const endpoint = this.endpoint();
    if (!endpoint) {
      return [];
    }
    const age = endpoint.uptime_sec;
    return [
      {label: 'ENDPOINT NAME', value: endpoint.endpoint || NA},
      {label: 'ENDPOINT URL', value: endpoint.url || NA, href: ''},
      {label: 'MODEL NAME', value: endpoint.model || NA},
      {label: 'MODEL SOURCE', value: endpoint.model_source || NA},
      {label: 'MODEL VERSION', value: endpoint.model_version || NA},
      {label: 'AGE', value: age ? this.duration.transform(age) : NA},
      {label: 'PREPROCESS ARTIFACT', value: endpoint.preprocess_artifact || NA},
      {label: 'INPUT TYPE', value: endpoint.input_type || NA},
      {label: 'INPUT SIZE', value: endpoint.input_size ? this.fileSize.transform(endpoint.input_size, fileSizeConfigStorage) : NA}
    ];
  });
}
