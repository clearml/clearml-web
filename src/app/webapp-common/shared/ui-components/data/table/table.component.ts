import {
  AfterContentInit,
  ChangeDetectorRef,
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  OnDestroy,
  Output,
  TemplateRef,
  computed,
  contentChildren,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
  viewChild
} from '@angular/core';
import {get} from 'lodash-es';
import {BehaviorSubject, Subject, Subscription, combineLatest, distinctUntilChanged, interval} from 'rxjs';
import {debounce, filter, map, take, throttleTime} from 'rxjs/operators';
import {Store} from '@ngrx/store';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {injectResize} from 'ngxtension/resize';
import {CdkVirtualScrollViewport, CdkVirtualScrollableElement, ScrollingModule} from '@angular/cdk/scrolling';
import {NgTemplateOutlet} from '@angular/common';
import {MatButton} from '@angular/material/button';
import {MatIcon} from '@angular/material/icon';
import {asString, download, generateCsv, mkConfig} from 'export-to-csv';

import {selectScaleFactor} from '@common/core/reducers/view.reducer';
import {sortCol} from '@common/shared/utils/sortCol';
import {prepareColsForDownload, sanitizeCSVCell} from '@common/shared/utils/download';
import {DotsLoadMoreComponent} from '@common/shared/ui-components/indicators/dots-load-more/dots-load-more.component';
import {
  ColHeaderTypeEnum,
  FilterMetadata,
  ISmCol,
  SortMeta,
  TableRowCollapseEvent,
  TableRowExpandEvent
} from './table.consts';
import {SmTemplateDirective} from './sm-template.directive';
import {TableViewComponent} from './table-view/table-view.component';

export interface TableContextMenuSelectEventExt {
  originalEvent?: Event;
  data?: unknown;
  single?: boolean;
  index?: number;
}

/** Rows are tagged with this marker when they occupy an expansion-detail slot. */
const EXPANSION_ROW = '__smTableExpansionRow__';

@Component({
  selector: 'sm-table',
  templateUrl: './table.component.html',
  styleUrls: ['./table.component.scss'],
  host: {
    // Row/card heights were CSS custom properties on the p-table element; they now live on the
    // host so both the scroll wrapper and the projected table can read them.
    '[style.--table-row-height]': 'rowHeight() + "px"',
    '[style.--card-height]': '(cardsCollapsed() ? 48 : cardHeight()) + "px"',
    '[class.card-view]': 'minimizedView()',
    '[class.has-header]': '!noHeader()',
    '[class.flex-scrollable]': 'scrollable() && scrollHeight() === "flex"'
  },
  imports: [
    ScrollingModule,
    TableViewComponent,
    NgTemplateOutlet,
    DotsLoadMoreComponent,
    MatButton,
    MatIcon
  ]
})
export class TableComponent<D extends {id: string}> implements AfterContentInit, OnDestroy {
  private element = inject(ElementRef);
  private cdr = inject(ChangeDetectorRef);
  private store = inject(Store);
  private resizeComponent$ = injectResize({emitInitialResult: true, debounce: 5})
    .pipe(
      map(res => res.width + res.height),
      distinctUntilChanged()
    );

  public active = false;
  public bodyTemplate: TemplateRef<{$implicit: ISmCol; rowData: D; rowIndex: number; expanded: boolean}>;
  public cardTemplate: TemplateRef<{rowData: D; rowNumber: number; selected: boolean}>;
  public footerTemplate: TemplateRef<{$implicit: ISmCol}>;
  public rowExpansionTemplate: TemplateRef<{$implicit: D; lastFrame: boolean}>;
  public cardHeaderTemplate: TemplateRef<null>;
  public checkboxTemplate: TemplateRef<{$implicit: ISmCol}>;
  public sortFilterTemplate: TemplateRef<{$implicit: ISmCol}>;
  private loadMoreSubscription: Subscription;
  private loadMoreDebouncer: Subject<null>;
  public lastRowExpanded: boolean;
  public noDataTop: number;
  public rightClicked: boolean;

  readonly colHeaderTypeEnum = ColHeaderTypeEnum;

  private view = viewChild(TableViewComponent);
  private viewport = viewChild(CdkVirtualScrollViewport);
  private scrollableElement = viewChild(CdkVirtualScrollableElement);
  templates = contentChildren(SmTemplateDirective);

  private scaleFactor: number;
  private resize$ = new BehaviorSubject<number>(null);
  private waitForClick: number;

  /** Expanded row ids. Seeded from `expandedRowKeys`, then owned by this component. */
  private expandedKeys = signal<Record<string, boolean>>({});

  scrollHeight = input('flex');
  autoLoadMore = input(false);
  columnResizeMode = input('expand' as 'fit' | 'expand');
  expandableRows = input(false);
  expandRowOnClick = input(true);
  /**
   * Clicking the already-selected row clears the selection instead of re-emitting it, so a detail
   * panel driven by that selection closes.
   *
   * Off by default: most tables want a repeat click on the open row to be a no-op. Consumers that
   * turn it on must treat a null selection as "close" — the workers, queues and resources tables
   * already do, since each has an explicit close button wired to the same null path.
   */
  deselectOnReselect = input(false);
  initialColumns = input<ISmCol[]>();
  tableData = input<D[]>();
  columnsOrder = input<string[]>();
  columns = input<ISmCol[]>();
  reorderableColumns = input(false);
  resizableColumns = input(false);
  scrollable = input(false);
  sortFields = input<SortMeta[]>();
  selection = input<D | D[]>();
  activeContextRow = input<D>();
  contextMenuOpen = input(false);
  first = input(0);
  rowsNumber = model(10);
  selectionMode = input<'multiple' | 'single' | null>('single');
  rowHeight = input(48);
  cardHeight = input(130);
  lazyLoading = input(false);
  keyboardControl = input(false);
  noMoreData = input<boolean>();
  rowHover = input<boolean>();
  noHeader = input(false);
  simple = input(false);
  expandedRowKeys = input<Record<string, boolean>>({});
  rowExpandMode = input<'multiple' | 'single'>('multiple');
  cardsCollapsed = input(false);
  minimizedView = input(false);
  filters = input<Record<string, FilterMetadata>>();
  noDataTemplate = input<TemplateRef<null>>();
  checkedItems = input([]);
  virtualScroll = input<boolean>();
  virtualScrollOptions = input<{itemSize?: number; appendOnly?: boolean; [key: string]: unknown}>({});
  minimizedTableHeader = input<string>();
  hasExperimentUpdate = input<boolean>();

  sortChanged = output<{field: ISmCol['id']; isShift: boolean}>();
  rowClicked = output<{e: MouseEvent; data: D}>();
  rowDoubleClicked = output<{e: MouseEvent; data: D}>();
  rowSelectionChanged = output<{data: D; originalEvent?: Event}>();
  rowExpanded = output<TableRowExpandEvent>();
  rowCollapsed = output<TableRowCollapseEvent>();
  firstChanged = output<number>();
  loadMoreClicked = output();
  // Kept as an EventEmitter: several consumers reassign it to disable the context menu.
  @Output() rowRightClick = new EventEmitter<{e: MouseEvent; rowData: D; single?: boolean}>();
  colReordered = output<string[]>();
  columnResized = output<{columnId: string; widthPx: number}>();
  cardsCollapsedToggle = output();

  /**
   * Visible columns in display order.
   *
   * Ordering is derived here rather than applied by mutating the array in place, as the previous
   * `orderColumns()` did. In-place mutation of a computed's value is invisible to the signal
   * graph, so the renderer never re-renders and a column reorder silently has no effect. PrimeNG
   * masked this by running its own change detection.
   */
  public visibleColumns = computed(() => {
    const cols = (this.columns() ?? []).filter(col => !col.hidden);
    const order = this.columnsOrder();
    return order?.length ? [...cols].sort((a, b) => sortCol(a.id, b.id, order)) : cols;
  });
  protected currRowsNumber = computed(() => this.tableData()?.length ?? this.rowsNumber() ?? 0);

  /** True while waiting for the first (or next) page of data. */
  public loading = signal(true);

  /**
   * True briefly while switching between the card and full layouts.
   *
   * The two layouts use different column sets, and changing the column set makes CdkTable rebuild
   * every row — so the `transition: height` that used to animate the persisting `<tr>` has no
   * previous value to animate from and never fires. Entering card view still animates because CSS
   * keyframes run on newly created elements; leaving it needs the keyframe scoped to this flag.
   * Keeping the flag transient means ordinary row creation (load, sort, filter) is unaffected.
   */
  public layoutSwitching = signal(false);

  /**
   * CDK Table throws if a row definition uses a `when` predicate while virtual scrolling is on,
   * and expansion detail rows require exactly such a predicate. Expansion therefore wins and
   * virtualization is skipped for those tables.
   */
  public useVirtualScroll = computed(() => !!this.virtualScroll() && !this.expandableRows());

  protected itemSize = computed(() =>
    this.minimizedView() ? this.cardHeight() : (this.virtualScrollOptions()?.itemSize as number ?? this.rowHeight())
  );

  protected showContextColumn = computed(() => this.rowRightClick.observed && !this.minimizedView());

  /**
   * `__filler__` is an unsized trailing column that absorbs any width the declared columns do not
   * use. Without it, a table narrower than its container has the surplus distributed *across* the
   * columns, so fixed-width columns render wider than they were declared.
   */
  public displayedColumnIds = computed(() => this.minimizedView()
    ? ['__card__']
    : [
      ...this.visibleColumns().map(col => col.id),
      '__filler__',
      ...(this.showContextColumn() ? ['__context__'] : [])
    ]
  );

  constructor() {
    effect(() => {
      if (this.columns()?.length > 0) {
        this.resize();
      }
    });

    // Flag the card <-> full layout switch so the rebuilt rows can animate (see layoutSwitching).
    let previousMinimized: boolean = null;
    effect(() => {
      const minimized = this.minimizedView();
      if (previousMinimized !== null && previousMinimized !== minimized) {
        this.layoutSwitching.set(true);
        window.setTimeout(() => this.layoutSwitching.set(false), 400);
      }
      previousMinimized = minimized;
    });

    // Seed expansion state from the input whenever the consumer supplies a new map.
    effect(() => {
      this.expandedKeys.set({...(this.expandedRowKeys() ?? {})});
      this.refreshRows();
    });

    // Drop a local width override once the consumer's persisted width agrees with it.
    effect(() => {
      const cols = this.columns() ?? [];
      const overrides = this.widthOverrides();
      const settled = Object.keys(overrides)
        .filter(id => cols.find(col => col.id === id)?.style?.width === overrides[id]);
      if (settled.length) {
        this.widthOverrides.update(widths => {
          const next = {...widths};
          settled.forEach(id => delete next[id]);
          return next;
        });
      }
    });

    effect(() => {
      this.tableData();
      this.loading.set(!this.tableData());
    });

    // Filter changes reset the scroll offset, matching the previous behaviour.
    effect(() => {
      this.filters();
      if (!this.minimizedView() && this.active) {
        this.firstChanged.emit(0);
      }
    });

    effect(() => {
      if (this.view()) {
        this.active = true;
        this.calcNoDataOffset();
      }
    });

    this.loadMoreDebouncer = new Subject();
    this.loadMoreSubscription = this.loadMoreDebouncer
      .pipe(throttleTime(1500))
      .subscribe(() => this.loadMoreClicked.emit());

    this.store.select(selectScaleFactor)
      .pipe(filter(s => !!s), take(1))
      .subscribe(scale => this.scaleFactor = scale);

    combineLatest([this.resize$, this.resizeComponent$])
      .pipe(
        takeUntilDestroyed(),
        debounce(([delay]) => interval(typeof delay === 'number' ? delay : 0))
      )
      .subscribe(() => {
        this.calcNoDataOffset();
        this.view()?.table()?.updateStickyColumnStyles();
      });
  }

  ngAfterContentInit(): void {
    this.templates().forEach(item => {
      switch (item.getType()) {
        case 'body':
          this.bodyTemplate = item.template as typeof this.bodyTemplate;
          break;
        case 'card':
          this.cardTemplate = item.template as typeof this.cardTemplate;
          break;
        case 'sort-filter':
          this.sortFilterTemplate = item.template as typeof this.sortFilterTemplate;
          break;
        case 'checkbox':
          this.checkboxTemplate = item.template as typeof this.checkboxTemplate;
          break;
        case 'cardFilter':
          this.cardHeaderTemplate = item.template as typeof this.cardHeaderTemplate;
          break;
        case 'footer':
          this.footerTemplate = item.template as typeof this.footerTemplate;
          break;
        case 'rowexpansion':
          this.rowExpansionTemplate = item.template as typeof this.rowExpansionTemplate;
          break;
        default:
          this.bodyTemplate = item.template as typeof this.bodyTemplate;
          break;
      }
    });
  }

  ngOnDestroy(): void {
    this.loadMoreSubscription.unsubscribe();
    this.loadMoreDebouncer.complete();
    this.loadMoreDebouncer.unsubscribe();
  }

  // ── layout ────────────────────────────────────────────────────────────────────────────────

  resize(delay: number = null) {
    this.resize$.next(delay);
  }

  /** Vertically centres the "no data" message in the scroll area. */
  private calcNoDataOffset() {
    const scroller = this.element.nativeElement.querySelector('.sm-table-scroller') as HTMLElement;
    const height = scroller?.getBoundingClientRect().height;
    if (height) {
      this.noDataTop = height / 2 - this.rowHeight() / 2 - 1;
      this.cdr.detectChanges();
    }
  }

  private scrollerElement(): HTMLElement | null {
    return this.viewport()?.elementRef.nativeElement
      ?? this.element.nativeElement.querySelector('.sm-table-scroller');
  }

  /** Public scroll hook — replaces reaching through to the table library's `scrollTo`. */
  public scrollTo(options: ScrollToOptions) {
    if (this.viewport()) {
      this.viewport().scrollTo({top: options.top, behavior: options.behavior});
    } else {
      this.scrollerElement()?.scrollTo(options);
    }
  }

  public scrollToIndex(rowIndex: number) {
    if (rowIndex < 0) {
      return;
    }
    if (this.useVirtualScroll() && this.viewport()) {
      const {height} = this.element.nativeElement.getBoundingClientRect();
      const rowsInPage = height / this.rowHeight();
      const maxScroll = Math.ceil(this.currRowsNumber() - rowsInPage);
      this.viewport().scrollToIndex(Math.min(maxScroll, rowIndex));
      return;
    }
    const row = this.element.nativeElement.getElementsByTagName('tr')[rowIndex] as HTMLTableRowElement;
    if (row) {
      let location = row.offsetTop;
      if (rowIndex + 1 === this.tableData()?.length) {
        location += row.getBoundingClientRect().height;
      }
      this.scrollTo({top: location, behavior: 'smooth'});
    }
  }

  public scrollToElement(data: D) {
    this.scrollToIndex(this.tableData().findIndex(row => row.id === data.id));
  }

  focusSelected() {
    this.element.nativeElement.getElementsByClassName('selected')[0]?.focus();
  }

  onFirstChanged(event: number) {
    this.firstChanged.emit(event);
  }

  // ── columns ───────────────────────────────────────────────────────────────────────────────

  /**
   * Retained for API compatibility — ordering is now derived by the `visibleColumns` computed, so
   * there is nothing to apply imperatively.
   */
  orderColumns() {
    /* no-op */
  }

  /** Applies a column move by index and reports the resulting order. */
  reorderColumn(previousIndex: number, currentIndex: number) {
    if (previousIndex === currentIndex) {
      return;
    }
    const ids = this.visibleColumns().map(col => col.id);
    const [moved] = ids.splice(previousIndex, 1);
    ids.splice(currentIndex, 0, moved);
    this.colReordered.emit(ids);
    this.resize();
  }

  /** Translates a header drop into an index move. */
  reorderColumnByDrop({sourceId, targetId, after}: {sourceId: string; targetId: string; after: boolean}) {
    const ids = this.visibleColumns().map(col => col.id);
    const from = ids.indexOf(sourceId);
    const targetIndex = ids.indexOf(targetId);
    if (from < 0 || targetIndex < 0) {
      return;
    }
    // Compute the insertion point on the list with the dragged column removed, so dropping
    // "after" a column to the right of the source lands where the user aimed.
    const withoutSource = ids.filter(id => id !== sourceId);
    const anchor = withoutSource.indexOf(targetId);
    this.reorderColumn(from, anchor + (after ? 1 : 0));
  }

  colResize({delta, element}: {delta: number; element: HTMLElement}) {
    if (!delta) {
      return;
    }
    const columnId = element.attributes.getNamedItem('data-col-id')?.value;
    const col = this.columns().find(c => c.id === columnId);
    const colWidth = col?.style?.width?.endsWith('px')
      ? parseInt(col.style.width.slice(0, -2), 10)
      : element.getBoundingClientRect().width || 0;
    const widthPx = Math.max(30, colWidth + delta);

    // Apply immediately so the drag feels direct, the way PrimeNG's own resize did. Consumers
    // persist the width and feed it back through `columns`; until then this override wins.
    this.widthOverrides.update(widths => ({...widths, [columnId]: `${widthPx}px`}));
    this.columnResized.emit({columnId, widthPx});
  }

  /**
   * Locally applied column widths, keyed by column id. Cleared for a column once the incoming
   * `columns` input reports the same width, so the consumer's persisted state takes over.
   */
  private widthOverrides = signal<Record<string, string>>({});

  public columnWidth = (col: ISmCol) => this.widthOverrides()[col.id] ?? col.style?.width;

  /**
   * Actual rendered width of each header `<th>`, keyed by column id. Columns without an explicit
   * `col.style.width` are sized by the browser's table layout algorithm rather than `columnWidth`,
   * so the expansion row's nested `<table>` (which needs `table-layout: fixed` to line its own
   * cells up with the outer columns) has no other way to learn their width. Fed by an `ngxResize`
   * observer on every header cell — see table-view.component.html.
   */
  private headerCellWidths = signal<Record<string, number>>({});

  public setHeaderCellWidth(colId: string, width: number) {
    if (this.headerCellWidths()[colId] !== width) {
      this.headerCellWidths.update(widths => ({...widths, [colId]: width}));
    }
  }

  public headerCellWidth = (col: ISmCol) => {
    const width = this.headerCellWidths()[col.id];
    return width ? `${width}px` : undefined;
  };

  /**
   * Total table width for resizable tables.
   *
   * With `table-layout: auto` the browser shrinks columns to fit the container, so an explicit
   * `width` on a `<th>` is ignored and a resize appears to do nothing. PrimeNG worked around this
   * by writing the summed width onto the table (its `tableWidthState`); the table then overflows
   * its container and the scroll wrapper scrolls horizontally. Returns null — meaning "let the
   * browser decide" — unless every visible column carries an explicit px width.
   */
  public tableWidth = computed<number | null>(() => {
    if (!this.resizableColumns() || this.minimizedView()) {
      return null;
    }
    let total = 0;
    for (const col of this.visibleColumns()) {
      const width = parseInt(this.columnWidth(col) ?? '', 10);
      if (isNaN(width)) {
        return null;
      }
      total += width;
    }
    return total || null;
  });

  updateColumnsWidth(columnId: string, width: number, delta: number) {
    const columns = this.visibleColumns();
    if (columnId) {
      const colIndex = columns.findIndex(col => col.id === columnId);
      delta = width - parseInt(columns[colIndex].style?.width, 10);
      if (width < 30) {
        width = 30;
      }
      columns[colIndex].style = {...columns[colIndex].style, width: `${width}px`};
      if (columns[colIndex + 1]) {
        const newWidth = parseInt(columns[colIndex + 1]?.style.width, 10) - delta;
        if (newWidth < 30) {
          columns[colIndex + 1].style = {...columns[colIndex + 1].style, width: '30px'};
          columns[colIndex].style = {...columns[colIndex].style, width: `${width - 30 + newWidth}px`};
        } else {
          columns[colIndex + 1].style = {...columns[colIndex + 1].style, width: `${newWidth}px`};
        }
      }
    }
    columns.forEach(col => {
      this.columnResized.emit({columnId: col.id, widthPx: parseInt(col.style.width, 10)});
    });
  }

  // ── sorting ───────────────────────────────────────────────────────────────────────────────

  onSortChanged(event: {field: ISmCol['id']; isShift: boolean}) {
    this.sortChanged.emit(event);
  }

  get sortableCols(): ISmCol[] {
    return (this.initialColumns() || this.visibleColumns()).filter(col => col.sortable);
  }

  sortItemClick($event: {event?: MouseEvent; itemValue: string}, colId: string) {
    this.sortChanged.emit({isShift: $event.event.shiftKey, field: colId});
  }

  getOrder(colId: string) {
    return this.sortFields()?.find(field => field.field === colId)?.order;
  }

  // ── selection ─────────────────────────────────────────────────────────────────────────────

  onRowSelected(event: {data: D; originalEvent?: Event}) {
    if (this.selection() && !Array.isArray(this.selection()) && event.data.id === (this.selection() as D).id) {
      this.rowSelectionChanged.emit({data: null, originalEvent: event.originalEvent});
    } else {
      this.rowSelectionChanged.emit(event);
    }
  }

  onRowDeselected(event: {data: D; originalEvent?: Event}) {
    if (this.minimizedView() || this.deselectOnReselect()) {
      this.rowSelectionChanged.emit({data: null, originalEvent: event.originalEvent});
    } else {
      this.rowSelectionChanged.emit({data: event.data, originalEvent: event.originalEvent});
    }
  }

  isRowSelected(entity: {id: string}) {
    if (!entity) {
      return false;
    }
    return this.checkedItems()?.length > 0 &&
      this.checkedItems().some((selected: {id: string}) => selected?.id === entity.id);
  }

  isSelected = (rowData: D) =>
    Array.isArray(this.selection())
      ? (this.selection() as D[]).some(s => s.id === rowData.id)
      : (this.selection() as D)?.id === rowData?.id;

  /**
   * Row activation. Selection mode decides whether a click selects or deselects, and
   * `expandRowOnClick` decides whether it also toggles the expansion detail.
   */
  onRowActivated(event: MouseEvent, rowData: D) {
    const minimized = this.minimizedView();

    if (!minimized && this.expandableRows() && this.expandRowOnClick() && event.type === 'click') {
      this.toggleRow(rowData, event);
    }

    // Selection fires in both layouts — in card mode this is the only click path, and it is what
    // drives the split view's navigation. Previously PrimeNG's `pSelectableRow` supplied it.
    if (this.selectionMode() && event.type === 'click') {
      if (this.isSelected(rowData)) {
        this.onRowDeselected({data: rowData, originalEvent: event});
      } else {
        this.onRowSelected({data: rowData, originalEvent: event});
      }
    }

    // rowClicked / rowDoubleClicked stay suppressed in card mode, matching the old template.
    if (!minimized) {
      this.checkClick({e: event, data: rowData});
    }
  }

  onRowContextMenu(event: MouseEvent, rowData: D) {
    if (!this.rowRightClick.observed) {
      return;
    }
    event.preventDefault();
    this.openContext({originalEvent: event, data: rowData});
  }

  // ── expansion ─────────────────────────────────────────────────────────────────────────────

  public isExpanded = (rowData: D) => !!rowData && !!this.expandedKeys()[rowData.id];

  /** Row-definition predicate for the expansion detail row. */
  public isExpansionRow = (_index: number, rowData: D) => this.isExpanded(rowData);

  /**
   * Re-runs the row definitions' `when` predicates.
   *
   * CdkTable only evaluates them while rendering rows, i.e. when the data changes. Expansion
   * state is not data, so without this an expand/collapse that does not also refetch leaves the
   * detail row exactly as it was — collapsing appeared to do nothing.
   *
   * `untracked` is essential, not defensive. This is purely imperative, but `renderRows()`
   * synchronously evaluates `isExpansionRow`, which reads `expandedKeys` — so calling it from a
   * reactive context silently subscribes that context to expansion state. The seeding effect below
   * does exactly that, and since it also *writes* `expandedKeys`, it became self-triggering: every
   * expand was reset to the input's value before it could render, and the table simply never
   * expanded. Nothing here should ever be a dependency source.
   */
  private refreshRows() {
    untracked(() => this.view()?.table()?.renderRows());
  }

  public toggleRow(rowData: D, originalEvent?: Event) {
    if (!rowData) {
      return;
    }
    const expanded = !!this.expandedKeys()[rowData.id];
    if (expanded) {
      this.expandedKeys.update(keys => {
        const next = {...keys};
        delete next[rowData.id];
        return next;
      });
      this.updateNumberOfRows({event: {originalEvent, data: rowData}, expanded: false});
      this.rowCollapsed.emit({originalEvent, data: rowData});
    } else {
      this.expandedKeys.update(keys =>
        this.rowExpandMode() === 'single' ? {[rowData.id]: true} : {...keys, [rowData.id]: true}
      );
      this.updateNumberOfRows({event: {originalEvent, data: rowData}, expanded: true});
      this.rowExpanded.emit({originalEvent, data: rowData});
    }
    this.refreshRows();
  }

  updateNumberOfRows({event, expanded}: {event: TableRowExpandEvent; expanded: boolean}) {
    const expandedIndex = (this.tableData() ?? []).findIndex(row => row.id === (event.data as D)?.id);
    this.lastRowExpanded = expanded && expandedIndex === this.currRowsNumber() - 1;
  }

  // ── context menu ──────────────────────────────────────────────────────────────────────────

  openContext({originalEvent, data, single}: TableContextMenuSelectEventExt) {
    if (this.rowRightClick.observed) {
      this.rightClicked = !single;
      this.rowRightClick.emit({e: originalEvent as MouseEvent, rowData: data as D, single});
    }
  }

  // ── keyboard ──────────────────────────────────────────────────────────────────────────────

  @HostListener('keydown', ['$event'])
  keyDownHandler(event: KeyboardEvent) {
    if (this.keyboardControl() === false || !['ArrowDown', 'ArrowUp'].includes(event.key)) {
      return;
    }
    event.preventDefault();
    this.incrementIndex(event.key === 'ArrowDown' ? 1 : -1);
    setTimeout(() => {
      let selected = this.element.nativeElement.querySelectorAll('.table-card.selected');
      if (selected.length < 1) {
        selected = this.element.nativeElement.querySelectorAll('tr.selected');
      }
      if (selected?.length === 1) {
        selected[0].scrollIntoView({block: 'nearest', inline: 'nearest'});
      }
    }, 0);
  }

  incrementIndex(change: number) {
    const currentIndex = this.getCurrentIndex();
    if (currentIndex == -1) {
      return;
    }
    if (this.tableData().length && this.tableData().length - currentIndex < 3 && !this.noMoreData()) {
      this.loadMore();
    }
    const nextSelected = this.selection() ? this.tableData()[currentIndex + change] : this.tableData()[0];
    if (nextSelected) {
      this.rowSelectionChanged.emit({data: nextSelected});
    }
  }

  getCurrentIndex() {
    if (this.selection() && !Array.isArray(this.selection())) {
      return this.tableData().findIndex(row => row.id === (this.selection() as D).id);
    }
    return 0;
  }

  // ── click disambiguation ──────────────────────────────────────────────────────────────────

  checkClick(param: {data: D; e: MouseEvent}) {
    if (param.e.type === 'dblclick' || this.waitForClick) {
      window.clearTimeout(this.waitForClick);
      this.waitForClick = null;
      this.rowDoubleClicked.emit(param);
    } else {
      this.waitForClick = window.setTimeout(() => {
        this.rowClicked.emit(param);
        this.waitForClick = null;
      }, 250);
    }
  }

  // ── load more ─────────────────────────────────────────────────────────────────────────────

  loadMore() {
    this.loading.set(true);
    if (this.autoLoadMore()) {
      this.loadMoreClicked.emit();
    } else {
      this.loadMoreDebouncer.next(null);
    }
  }

  protected showLoadMore = computed(() =>
    this.lazyLoading() && !this.noMoreData() && !this.lastRowExpanded && (this.tableData()?.length ?? 0) > 0
  );

  // ── data access ───────────────────────────────────────────────────────────────────────────

  trackByFunction = (index: number, item: D) =>
    item?.id || (item as Record<string, unknown>)?.name || index;

  getBodyData(rowData: D, col: ISmCol) {
    return get(rowData, col.id);
  }

  // ── CSV export ────────────────────────────────────────────────────────────────────────────

  preProcessRows(cols: {field: string; name?: string}[]) {
    return this.tableData().map(row =>
      cols.reduce((acc, dCol) => {
        const val = get(row, dCol.field.split('.').map((level: string) => level.replace('%2E', '.')), '') as unknown;
        acc[dCol.name] = Array.isArray(val)
          ? val.toString()
          : typeof val === 'string'
            ? sanitizeCSVCell(val.replace(/\r?\n|\r/g, ''))
            : val as string | number | boolean;
        return acc;
      }, {} as Record<string, string | number | boolean>)
    );
  }

  getTableCopy() {
    const colsOrder = this.columnsOrder() ?? this.visibleColumns().map(col => col.id);
    const sortedAllColumns = colsOrder.map(id => this.columns().find(col => col.id === id));
    const downloadCols = prepareColsForDownload(sortedAllColumns);
    const rows = this.preProcessRows(downloadCols);
    const csvConfig = mkConfig({useKeysAsHeaders: true});
    return asString(generateCsv(csvConfig)(rows));
  }

  downloadTableAsCSV(tableName?: string) {
    const options = mkConfig({
      filename: `${tableName}${tableName ? '-' : ''}table`,
      showColumnHeaders: true
    });

    const colsOrder = this.columnsOrder() ?? this.visibleColumns().map(col => col.id);
    const sortedAllColumns = colsOrder.map(id => this.columns().find(col => col.id === id)).filter(col => !!col);
    const rest = this.columns().filter(col => !colsOrder.includes(col.id));
    const downloadCols = prepareColsForDownload([...sortedAllColumns, ...rest]);
    options.columnHeaders = downloadCols.map(dCol => dCol.name);

    const csv = generateCsv(options)(this.preProcessRows(downloadCols));
    download(options)(csv);
  }
}

export {EXPANSION_ROW};
