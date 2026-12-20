import {Component, input, output} from '@angular/core';
import {ResultLineComponent} from '@common/shared/ui-components/panel/result-line/result-line.component';
import {LlmProfileOption} from '@common/shared/utils/llm-profiles';

@Component({
  selector: 'sm-search-result-llm-model',
  imports: [
    ResultLineComponent
  ],
  templateUrl: './search-result-llm-model.component.html',
  styleUrl: '../search-result-common.component.scss'
})
export class SearchResultLlmModelComponent {

  entity = input<LlmProfileOption>()
  llmModelSelected = output<LlmProfileOption>();
}
