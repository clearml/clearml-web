import {Pipe, PipeTransform} from '@angular/core';

@Pipe({
  name: 'getVariantWithoutRound',
  })
export class GetVariantWithoutRoundPipe implements PipeTransform {

  transform(col: {metric_hash?: string; variant_hash?: string; valueType?: string}, metrics: Record<string, Record<string, Record<string, number>>>): number {
    return metrics?.[col.metric_hash]?.[col.variant_hash]?.[col.valueType];
  }

}
