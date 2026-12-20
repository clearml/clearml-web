import {Directive, Input} from '@angular/core';
import {AbstractControl, NG_VALIDATORS, ValidationErrors, Validator, ValidatorFn} from '@angular/forms';

@Directive({
  selector : '[smUniqueInListSyncValidator]',
  providers: [{provide: NG_VALIDATORS, useExisting: UniqueInListSyncValidatorDirective, multi: true}],
})
export class UniqueInListSyncValidatorDirective implements Validator {
  @Input() prefix: string;

  validate(control: AbstractControl): ValidationErrors | null {
    return uniqueInListValidator(this.prefix)(control);
  }
}

export function uniqueInListValidator(prefix: string): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const existingNames = control.value.map((c: Record<string, any>) => c[prefix]?.value ?? c[prefix]).filter((c: unknown) => c);
    const forbidden = hasDuplicates(existingNames);
    return existingNames && forbidden ? {[`uniqueName-${prefix}`]: duplicatesMap(existingNames)} : null;
  };
}

export function hasDuplicates(array: any[]) {
  return (new Set(array)).size !== array.length;
}

export function duplicatesMap(existingNames: any[]) {
  return existingNames.map((name: any) => (name || name === 0) && existingNames.filter((value: any) => value === name).length > 1);
}
