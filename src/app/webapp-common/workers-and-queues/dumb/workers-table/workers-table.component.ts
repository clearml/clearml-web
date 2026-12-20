import {Component, computed, effect, input, output, viewChild} from '@angular/core';
import {ColHeaderTypeEnum, ISmCol} from '@common/shared/ui-components/data/table/table.consts';
import {get} from 'lodash-es';
import {WORKERS_TABLE_COL_FIELDS} from '../../workers-and-queues.consts';
import {BaseTableView} from '@common/shared/ui-components/data/table/base-table-view';
import {WorkerExt} from '@common/workers-and-queues/actions/workers.actions';
import {TableComponent} from '@common/shared/ui-components/data/table/table.component';
import {SmTemplateDirective} from '@common/shared/ui-components/data/table/sm-template.directive';
import {DurationFormaterPipe} from '@common/shared/pipes/duration-formater.pipe';
import {TooltipDirective} from '@common/shared/ui-components/indicators/tooltip/tooltip.directive';
import {
  TableFilterSortComponent
} from '@common/shared/ui-components/data/table/table-filter-sort/table-filter-sort.component';
import {
  ShowTooltipIfEllipsisDirective
} from '@common/shared/ui-components/indicators/tooltip/show-tooltip-if-ellipsis.directive';
import {ReplicaBadgeComponent} from '@common/shared/components/replica-badge/replica-badge.component';
import {badgesInView, TaskInView} from '@common/shared/components/replica-badge/replica-attribution';


@Component({
  selector: 'sm-workers-table',
  templateUrl: './workers-table.component.html',
  styleUrls: ['./workers-table.component.scss'],
  imports: [
    TableComponent,
    SmTemplateDirective,
    DurationFormaterPipe,
    TooltipDirective,
    TableFilterSortComponent,
    ShowTooltipIfEllipsisDirective,
    ReplicaBadgeComponent,
  ]
})
export class WorkersTableComponent extends BaseTableView {
  override entitiesKey = 'workers';
  override selectedEntitiesKey = 'selectedWorker';

  private readonly baseCols = [
    {
      id: WORKERS_TABLE_COL_FIELDS.ID,
      headerType: ColHeaderTypeEnum.sortFilter,
      header: 'AVAILABLE WORKERS',
      style: {width: '400px'},
      sortable: true,
    },
    {
      id: WORKERS_TABLE_COL_FIELDS.TASK,
      headerType: ColHeaderTypeEnum.sortFilter,
      header: 'CURRENTLY RUNNING TASK',
      style: {width: '400px'},
      sortable: true,
    },
    {
      id: WORKERS_TABLE_COL_FIELDS.TASK_RUNNING_TIME,
      headerType: ColHeaderTypeEnum.sortFilter,
      header: 'TASK RUNNING TIME',
      style: {width: '200px'},
      sortable: true,
    },
    {
      id: WORKERS_TABLE_COL_FIELDS.TASK_ITERATIONS,
      headerType: ColHeaderTypeEnum.sortFilter,
      header: 'ITERATION',
      style: {width: '150px'},
      sortable: true,
    },
  ] as ISmCol[];

  protected cols = computed<ISmCol[]>(() => this.baseCols.map(col => {
    const width = this.columnsWidth()[col.id];
    return width ? {...col, style: {...col.style, width: `${width}px`, minWidth: `${width}px`}} : col;
  }));
  protected readonly WORKERS_TABLE_COL_FIELDS = WORKERS_TABLE_COL_FIELDS;

  workers = input<WorkerExt[]>();
  selectedWorker = input<WorkerExt>();
  // A scaled app's replicas carry its name: task id -> which copy it is (DAG-20857). The rows keep
  // the table's sort, and a group's badges share a colour.
  protected badges = computed(() => badgesInView((this.workers() ?? []).map(worker => worker?.task as TaskInView)));
  // User-dragged column widths (px), keyed by column id. Persisted in user preferences.
  columnsWidth = input<Record<string, number>>({});
  columnResized = output<{columnId: string; widthPx: number}>();
  workerSelected = output<WorkerExt>();
  sortedChanged = output<{
        isShift: boolean;
        colId: ISmCol['id'];
    }>();

  tableContainer = viewChild<HTMLDivElement>('tableContainer');

  constructor() {
    super();
    effect(() => {
      if (this.workers() && this.selectedWorker()) {
        this.table()?.focusSelected();
        const index = this.workers().findIndex(w => w.id === this.selectedWorker().id)
        if (index > -1) {
          this.table().scrollToIndex(index);
        }
      }
    });
  }

  getBodyData(rowData: any, col: ISmCol): any {
    return get(rowData, col.id);
  }

  onRowClicked(event: {data: WorkerExt}) {
    this.workerSelected.emit(event.data);
  }

  override scrollTableToTop() {
    this.tableContainer().scroll({top: 0});
  }

  onSortChanged(isShift: boolean, colId: ISmCol['id']) {
    this.sortedChanged.emit({isShift, colId});
    this.scrollTableToTop();
  }


  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  emitSelection(selection: any[]) {}

  openContextMenu(data: { e: Event; rowData: WorkerExt; single?: boolean; backdrop?: boolean }) {}
}
