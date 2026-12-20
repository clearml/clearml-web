import { Pipe, PipeTransform } from '@angular/core';
import {filesize, FilesizeOptions} from 'filesize';

export const fileSizeConfigStorage = {
  base: 2,
  round: 2,
  symbols: {KiB: 'KB', kB: 'KB', k: 'K', B: 'B', MiB: 'MB', MB: 'MB', GiB: 'GB' } as unknown
} as FilesizeOptions;

export const fileSizeConfigCount = {
  base: 10,
  round: 2,
  symbols: {kB: 'K', k: 'K', B: ' ',  MB: 'M',  GB: 'G' } as unknown
} as FilesizeOptions;

@Pipe({
  name: 'filesize',
  })
export class FileSizePipe implements PipeTransform {
  private static transformOne(value: number, options?: FilesizeOptions): string {
    return filesize(value, options) as string;
  }

  transform(value: number, options?: FilesizeOptions): string | number | (string | number)[] {
    if (Array.isArray(value)) {
      return (value as number[]).map((val): string | number | (string | number)[] => this.transform(val, options)) as (string | number)[];
    }
    // `Number.isFinite`, not `typeof value === 'number'`: NaN and ±Infinity are numbers, and
    // `filesize()` throws a TypeError on them. A throw inside a pipe aborts the whole surrounding
    // template, so one bad arithmetic expression used to take out an entire dataset card. Passing
    // the value through instead keeps the failure local and visible.
    if (!Number.isFinite(value)) {
      return value;
    }
    return FileSizePipe.transformOne(value, options);
  }
}
