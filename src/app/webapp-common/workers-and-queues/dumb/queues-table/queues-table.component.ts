import {
  ChangeDetectorRef,
  Component, computed, effect,
  inject,
  input,
  output,
  signal
} from '@angular/core';
import {ColHeaderTypeEnum, ISmCol} from '@common/shared/ui-components/data/table/table.consts';
import {get} from 'lodash-es';
import {QUEUES_TABLE_COL_FIELDS} from '../../workers-and-queues.consts';
import {BaseTableView} from '@common/shared/ui-components/data/table/base-table-view';
import {Queue} from '@common/workers-and-queues/actions/queues.actions';
import {
  TableFilterSortComponent
} from '@common/shared/ui-components/data/table/table-filter-sort/table-filter-sort.component';
import {MenuComponent} from '@common/shared/ui-components/panel/menu/menu.component';
import {TableComponent} from '@common/shared/ui-components/data/table/table.component';
import {SmTemplateDirective} from '@common/shared/ui-components/data/table/sm-template.directive';
import {
  ShowTooltipIfEllipsisDirective
} from '@common/shared/ui-components/indicators/tooltip/show-tooltip-if-ellipsis.directive';
import {TooltipDirective} from '@common/shared/ui-components/indicators/tooltip/tooltip.directive';
import {ClipboardModule} from 'ngx-clipboard';
import {MatMenuItem} from '@angular/material/menu';
import {MatIconModule} from '@angular/material/icon';
import {TimeAgoPipe} from '@common/shared/pipes/timeAgo';
import {QueuesMenuComponent} from '~/features/workers-and-queues/dumb/queues-menu/queues-menu.component';
import {BudgetExceededBadgeComponent} from '@common/shared/components/budget-exceeded-badge/budget-exceeded-badge.component';


@Component({
  selector: 'sm-queues-table',
  templateUrl: './queues-table.component.html',
  styleUrls: ['./queues-table.component.scss'],
  imports: [
    QueuesMenuComponent,
    TableFilterSortComponent,
    MenuComponent,
    TableComponent,
    MatIconModule,
    SmTemplateDirective,
    ShowTooltipIfEllipsisDirective,
    TooltipDirective,
    ClipboardModule,
    MatMenuItem,
    TimeAgoPipe,
    BudgetExceededBadgeComponent,
  ]
})
export class QueuesTableComponent extends BaseTableView {
  override entitiesKey = 'queues';
  override selectedEntitiesKey = 'selectedQueue';

  private changeDetector = inject(ChangeDetectorRef);

  protected cols = computed<ISmCol[]>(() => {
    const columns = [
      {
        id: QUEUES_TABLE_COL_FIELDS.NAME,
        headerType: ColHeaderTypeEnum.sortFilter,
        header: 'QUEUE',
        style:  {width: '250px'},
        sortable: true,
      },
      {
        id: QUEUES_TABLE_COL_FIELDS.WORKERS,
        headerType: ColHeaderTypeEnum.sortFilter,
        header: 'WORKERS',
        style: {width: '100px'},
        sortable: true,
      },
      {
        id: QUEUES_TABLE_COL_FIELDS.TASK,
        headerType: ColHeaderTypeEnum.sortFilter,
        header: 'NEXT TASK',
        style: {width: '250px'},
        sortable: true,
      },
      {
        id: QUEUES_TABLE_COL_FIELDS.LAST_UPDATED,
        headerType: ColHeaderTypeEnum.sortFilter,
        header: 'LAST UPDATED',
        style: {width: '180px'},
        sortable: true,
      },
      {
        id: QUEUES_TABLE_COL_FIELDS.IN_QUEUE,
        headerType: ColHeaderTypeEnum.sortFilter,
        header: 'IN QUEUE',
        style: {width: '150px'},
        sortable: true,
      }
    ] as ISmCol[];
    const sized = columns.map(col => {
      const width = this.columnsWidth()[col.id];
      return width ? {...col, style: {...col.style, width: `${width}px`, minWidth: `${width}px`}} : col;
    });
    // Filler column soaking up the leftover width while the info panel is closed. Not a real
    // column — no resize handle.
    return this.selectedQueue() ? sized : [...sized, {
      id: 'last',
      headerType: ColHeaderTypeEnum.title,
      header: '',
      style: {width: '600px'},
      disableDrag: true
    } as ISmCol];
  })

  protected readonly QUEUES_TABLE_COL_FIELDS = QUEUES_TABLE_COL_FIELDS;
  protected menuOpen = signal(false);
  contextQueue: Queue;

  queues = input<Queue[]>();
  selectedQueue = input<Queue[]>();
  short = input(true);
  // User-dragged column widths (px), keyed by column id. Persisted in user preferences.
  columnsWidth = input<Record<string, number>>({});
  columnResized = output<{columnId: string; widthPx: number}>();
  queueSelected = output<string>();
  deleteQueue = output<Queue>();
  renameQueue = output<Queue>();
  clearQueue = output<Queue>();
  sortedChanged = output<{
        isShift: boolean;
        colId: ISmCol['id'];
    }>();
  copySuccess = output<string>();

  constructor() {
    super();
    const effectRef = effect(() => {
      if (this.table() && this.selectedQueue()?.length && this.queues()?.length) {
        window.setTimeout(() => {
          this.table()?.scrollToElement(this.selectedQueue()?.[0]);
        }, 50);
        effectRef.destroy();
      }
    });
  }

  public menuPosition = signal<{ x: number; y: number }>(null);

  getBodyData(rowData: any, col: ISmCol) {
    return get(rowData, col.id);
  }

  openContextMenu(data: {e: MouseEvent; rowData: Queue}) {
    data.e.preventDefault();
    this.contextQueue = data.rowData;
    this.menuOpen.set(false);
    setTimeout(() => {
      this.menuPosition.set({x: data.e.clientX, y: data.e.clientY});
      this.menuOpen.set(true);
      this.changeDetector.detectChanges();
    }, 0);

  }

  onSortChanged(isShift: boolean, colId: ISmCol['id']) {
    this.sortedChanged.emit({isShift, colId});
    this.scrollTableToTop();
  }

  emitSelection(selection: any[]) {
  }
}
