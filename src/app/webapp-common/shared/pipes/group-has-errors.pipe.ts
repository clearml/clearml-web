import {Pipe, PipeTransform} from '@angular/core';

@Pipe({
  name: 'groupHasErrors',
  })
export class GroupHasErrorsPipe implements PipeTransform {
  transform(formValueChanged: unknown, invalid: unknown): string {
    return invalid? 'Group configuration is invalid': '';
  }
}
