import {SortMeta} from '@common/shared/ui-components/data/table/table.consts';
import {Queue} from '@common/workers-and-queues/actions/queues.actions';
import {get, orderBy} from 'lodash-es';
import {WorkerExt} from '@common/workers-and-queues/actions/workers.actions';
import {Queue as BLQ} from '~/business-logic/model/queues/queue';

export const sortTable = <T>(sortFields: SortMeta[], entities: T[]): T[] => {
  const srtByFields = sortFields.map(f => (entry: T) => {
      const val = get(entry, f.field);
      return typeof val === 'string' ? val.toLowerCase() : val;
    }
  );
  const srtByOrders = sortFields.map(f => f.order > 0 ? 'asc': 'desc');
  return orderBy<T>(entities, srtByFields, srtByOrders);
};

export const transformAndSortWorkers = (sortFields: SortMeta[], workers: WorkerExt[]): WorkerExt[] => sortTable<WorkerExt>(sortFields, workers.map(worker => ({
  ...worker,
  originalName: worker.originalName || worker.id,
  name: worker.originalName || worker.id
})));

export const calculateQueuesCaption = (queues: BLQ[]) =>
  queues.map(queue => ({...queue, caption: queue.display_name || queue.name} as Queue));

/** The server marks a queue served by an autoscaler with an `autoscaler_*` system tag */
export const isAutoscalerQueue = (queue: Pick<BLQ, 'system_tags'>) =>
  !!queue?.system_tags?.some(tag => tag.toLowerCase().startsWith('autoscaler_'));
