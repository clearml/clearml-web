import {Component, computed, input, output} from '@angular/core';
import {ResultLineComponent} from '@common/shared/ui-components/panel/result-line/result-line.component';
import {TimeAgoPipe} from '@common/shared/pipes/timeAgo';
import {EndpointStats} from '~/business-logic/model/serving/endpointStats';
import {ContainerInfo} from '~/business-logic/model/serving/containerInfo';

export type EndpointResultType = 'model' | 'gateway';

@Component({
  selector: 'sm-search-result-endpoint',
  imports: [
    ResultLineComponent,
    TimeAgoPipe
  ],
  templateUrl: './search-result-endpoint.component.html',
  styleUrl: '../search-result-common.component.scss'
})
export class SearchResultEndpointComponent {

  entity = input<EndpointStats | ContainerInfo>();
  type = input<EndpointResultType>('model');
  endpointSelected = output<EndpointStats | ContainerInfo>();

  protected label = computed(() => {
    const e = this.entity() as EndpointStats;
    return this.type() === 'gateway' ? (e.model || e.endpoint) : e.endpoint;
  });

  protected subLabel = computed(() => {
    const e = this.entity() as EndpointStats;
    return this.type() === 'gateway' ? e.endpoint : e.model;
  });
}
