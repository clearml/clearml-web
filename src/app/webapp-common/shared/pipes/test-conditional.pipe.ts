import {Pipe, PipeTransform} from '@angular/core';

interface ConditionalModel {
  groups: {defName: string; values: Record<string, unknown>}[];
}

@Pipe({
  name: 'testConditional',
  })
export class TestConditionalPipe implements PipeTransform {

  transform(model: ConditionalModel, conditional: {
    op: string;
    entries: {
      name: string;
      value: string;
    }[];
  }, groupIndex = 0): boolean {
    const conditions: boolean[] = [];
    conditional?.entries?.forEach(ent => {
        const matches = model.groups.filter(group => ent.name in group.values).map(group => group.values[ent.name]);
        const fieldVal = matches[groupIndex];
        const r = new RegExp(ent.value);
        conditions.push(r.test((fieldVal as string) ?? ''));
      }
    );
    if (conditional?.op === 'or') {
      return conditions.some(con => con);
    } else {
      return conditions.filter((con) => !con).length === 0;
    }
  }

}
