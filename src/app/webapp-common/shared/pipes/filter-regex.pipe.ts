import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'filterRegex',
  })
export class RegexPipe implements PipeTransform{

  transform(value: any, pattern: string) {
    if (!value) {
      return
    }

    if (typeof value === 'object') {
      return value.filter(({key}: {key: string}) => (new RegExp(pattern)).test(key));
    }
    return value.filter((param: string) => (new RegExp(pattern)).test(param));
  }
}
