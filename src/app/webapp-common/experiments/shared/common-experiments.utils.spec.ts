import {convertStopToComplete} from './common-experiments.utils';
import {ITableExperiment} from '@common/experiments/shared/common-experiment-model.model';

const task = (over: Partial<ITableExperiment>): ITableExperiment => ({
  id: 't1',
  status: 'in_progress',
  ...over,
} as ITableExperiment);

describe('convertStopToComplete', () => {
  it('maps a running task with a "stopping" status_message to the "aborting" transitional state', () => {
    const [result] = convertStopToComplete([task({status: 'in_progress', status_message: 'stopping'})]);
    expect(result.status).toBe('aborting');
  });

  it('keeps a running task as in_progress when it is not being stopped', () => {
    const [noMessage] = convertStopToComplete([task({status: 'in_progress', status_message: ''})]);
    expect(noMessage.status).toBe('in_progress');

    const [otherMessage] = convertStopToComplete([task({status: 'in_progress', status_message: 'worker reassigned'})]);
    expect(otherMessage.status).toBe('in_progress');
  });

  it('does not treat a non-running task with a "stopping" message as aborting', () => {
    // status_message can linger on an already-finished task; only in_progress should convert.
    const [result] = convertStopToComplete([task({status: 'stopped', status_message: 'stopping'})]);
    expect(result.status).toBe('stopped');
  });

  it('still maps closed to completed (pre-existing behavior)', () => {
    const [result] = convertStopToComplete([task({status: 'closed'})]);
    expect(result.status).toBe('completed');
  });

  it('leaves terminal statuses untouched', () => {
    const statuses: ITableExperiment['status'][] = ['completed', 'stopped', 'failed', 'published'];
    const results = convertStopToComplete(statuses.map(status => task({status})));
    expect(results.map(r => r.status)).toEqual(statuses);
  });

  it('converts each task independently within a mixed list', () => {
    const results = convertStopToComplete([
      task({id: 'a', status: 'in_progress', status_message: 'stopping'}),
      task({id: 'b', status: 'in_progress', status_message: ''}),
      task({id: 'c', status: 'closed'}),
      task({id: 'd', status: 'completed'}),
    ]);
    expect(results.map(r => r.status)).toEqual(['aborting', 'in_progress', 'completed', 'completed']);
  });
});
