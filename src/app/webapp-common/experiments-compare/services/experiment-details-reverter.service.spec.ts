import {describe, expect, it} from 'vitest';
import {LOCALE_ID} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {ExperimentDetailsReverterService} from './experiment-details-reverter.service';
import {ExperimentReverterService} from '~/features/experiments/shared/services/experiment-reverter.service';
import {ITask} from '~/business-logic/model/al-task';

const revert = (diff: string) => {
  TestBed.configureTestingModule({
    providers: [
      {provide: LOCALE_ID, useValue: 'en-US'},
      {provide: ExperimentReverterService, useValue: null},
    ],
  });
  const service = TestBed.inject(ExperimentDetailsReverterService);
  return service.revertExecution({script: {diff}, container: {}} as unknown as ITask);
};

describe('ExperimentDetailsReverterService.revertExecution', () => {
  it('splits the uncommitted changes into rows', () => {
    expect(revert('diff --git a/main.py b/main.py\n+ a row').uncommitted_changes)
      .toEqual(['diff --git a/main.py b/main.py', '+ a row']);
  });

  // DAG-8375: rows used to be replaced by a "content is too large to display" placeholder above 3000 rows
  it('keeps a diff of any size', () => {
    const rows = Array.from({length: 12000}, (_, i) => `+ row ${i}`);

    expect(revert(rows.join('\n')).uncommitted_changes).toEqual(rows);
  });

  it('keeps a diff holding very long rows', () => {
    const rows = [`+ ${'x'.repeat(5000)}`, '+ short'];

    expect(revert(rows.join('\n')).uncommitted_changes).toEqual(rows);
  });

  it('leaves an empty diff out', () => {
    expect(revert(undefined).uncommitted_changes).toBeUndefined();
  });
});
