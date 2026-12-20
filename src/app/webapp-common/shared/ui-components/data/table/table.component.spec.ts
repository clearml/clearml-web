import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideMockStore} from '@ngrx/store/testing';

import {TableComponent} from './table.component';
import {ColHeaderTypeEnum, ISmCol, TABLE_SORT_ORDER} from './table.consts';

/**
 * Acceptance suite for `sm-table`.
 *
 * Deliberately scoped to the component's *public* surface — inputs, outputs and public
 * methods — and to logic that needs no rendered table instance. Nothing here asserts on
 * rendered table DOM or third-party table APIs, so this suite is independent of the Angular
 * Material / CDK Table implementation.
 */

interface Row {
  id: string;
  name?: string;
  status?: string;
  tags?: string[];
  user?: {name?: string};
  cost?: number;
}

const row = (id: string, extra: Partial<Row> = {}): Row => ({id, name: `name-${id}`, ...extra});

const col = (id: string, extra: Partial<ISmCol> = {}): ISmCol => ({id, header: id.toUpperCase(), ...extra});

describe('TableComponent', () => {
  let component: TableComponent<Row>;
  let fixture: ComponentFixture<TableComponent<Row>>;

  beforeAll(() => {
    // jsdom has no ResizeObserver; `injectResize` subscribes to one in the constructor.
    globalThis.ResizeObserver ??= class {
      observe() { /* noop */ }
      unobserve() { /* noop */ }
      disconnect() { /* noop */ }
    } as unknown as typeof ResizeObserver;
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TableComponent],
      providers: [provideMockStore({})]
    }).compileComponents();

    fixture = TestBed.createComponent<TableComponent<Row>>(TableComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('column visibility and ordering', () => {
    it('excludes hidden columns', () => {
      fixture.componentRef.setInput('columns', [
        col('a'),
        col('b', {hidden: true}),
        col('c')
      ]);

      expect(component['visibleColumns']().map(c => c.id)).toEqual(['a', 'c']);
    });

    it('treats an absent columns input as empty', () => {
      expect(component['visibleColumns']()).toEqual([]);
    });

    it('orders visible columns by columnsOrder', () => {
      fixture.componentRef.setInput('columns', [col('a'), col('b'), col('c')]);
      fixture.componentRef.setInput('columnsOrder', ['c', 'a', 'b']);

      component.orderColumns();

      expect(component['visibleColumns']().map(c => c.id)).toEqual(['c', 'a', 'b']);
    });

    it('pushes columns missing from columnsOrder to the end', () => {
      fixture.componentRef.setInput('columns', [col('a'), col('unlisted'), col('b')]);
      fixture.componentRef.setInput('columnsOrder', ['b', 'a']);

      component.orderColumns();

      expect(component['visibleColumns']().map(c => c.id)).toEqual(['b', 'a', 'unlisted']);
    });

    it('exposes only sortable columns via sortableCols', () => {
      fixture.componentRef.setInput('columns', [
        col('a', {sortable: true}),
        col('b'),
        col('c', {sortable: true})
      ]);

      expect(component.sortableCols.map(c => c.id)).toEqual(['a', 'c']);
    });

    it('prefers initialColumns over visibleColumns for sortableCols', () => {
      fixture.componentRef.setInput('columns', [col('visible', {sortable: true})]);
      fixture.componentRef.setInput('initialColumns', [col('initial', {sortable: true})]);

      expect(component.sortableCols.map(c => c.id)).toEqual(['initial']);
    });
  });

  describe('row identity and data access', () => {
    it('tracks rows by id, falling back to name then index', () => {
      expect(component.trackByFunction(0, row('r1'))).toBe('r1');
      expect(component.trackByFunction(3, {name: 'no-id'} as unknown as Row)).toBe('no-id');
      expect(component.trackByFunction(7, undefined as unknown as Row)).toBe(7);
    });

    it('reads nested column values via the column id path', () => {
      const data = row('r1', {user: {name: 'shay'}});

      expect(component.getBodyData(data, col('user.name'))).toBe('shay');
      expect(component.getBodyData(data, col('missing.path'))).toBeUndefined();
    });
  });

  describe('selection', () => {
    it('isSelected matches a single selected row by id', () => {
      fixture.componentRef.setInput('selection', row('r2'));

      expect(component.isSelected(row('r2'))).toBe(true);
      expect(component.isSelected(row('r1'))).toBe(false);
    });

    it('isSelected matches any row of a multiple selection', () => {
      fixture.componentRef.setInput('selection', [row('r1'), row('r3')]);

      expect(component.isSelected(row('r3'))).toBe(true);
      expect(component.isSelected(row('r2'))).toBe(false);
    });

    it('isRowSelected reflects checkedItems, not selection', () => {
      fixture.componentRef.setInput('selection', row('r1'));
      fixture.componentRef.setInput('checkedItems', [row('r2')]);

      expect(component.isRowSelected(row('r2'))).toBe(true);
      expect(component.isRowSelected(row('r1'))).toBe(false);
      expect(component.isRowSelected(null)).toBe(false);
    });

    it('isRowSelected is false when nothing is checked', () => {
      fixture.componentRef.setInput('checkedItems', []);

      expect(component.isRowSelected(row('r1'))).toBe(false);
    });

    it('deselects when the already-selected row is re-selected', () => {
      const emitted: ({data: Row})[] = [];
      component.rowSelectionChanged.subscribe(e => emitted.push(e));
      fixture.componentRef.setInput('selection', row('r1'));

      component.onRowSelected({data: row('r1')});

      expect(emitted).toEqual([{data: null, originalEvent: undefined}]);
    });

    it('forwards selection of a different row unchanged', () => {
      const emitted: ({data: Row})[] = [];
      component.rowSelectionChanged.subscribe(e => emitted.push(e));
      fixture.componentRef.setInput('selection', row('r1'));

      const next = row('r2');
      component.onRowSelected({data: next});

      expect(emitted).toEqual([{data: next}]);
    });

    it('does not treat re-selection as deselection under a multiple selection', () => {
      const emitted: ({data: Row})[] = [];
      component.rowSelectionChanged.subscribe(e => emitted.push(e));
      fixture.componentRef.setInput('selection', [row('r1')]);

      const again = row('r1');
      component.onRowSelected({data: again});

      expect(emitted).toEqual([{data: again}]);
    });

    it('clears selection on deselect in minimized (card) view', () => {
      const emitted: ({data: Row})[] = [];
      component.rowSelectionChanged.subscribe(e => emitted.push(e));
      fixture.componentRef.setInput('minimizedView', true);

      component.onRowDeselected({data: row('r1')});

      expect(emitted).toEqual([{data: null, originalEvent: undefined}]);
    });

    it('re-emits the row on deselect by default, leaving a detail panel open', () => {
      const emitted: ({data: Row})[] = [];
      component.rowSelectionChanged.subscribe(e => emitted.push(e));

      const clicked = row('r1');
      component.onRowDeselected({data: clicked});

      expect(emitted).toEqual([{data: clicked, originalEvent: undefined}]);
    });

    it('clears selection on deselect when deselectOnReselect is set', () => {
      const emitted: ({data: Row})[] = [];
      component.rowSelectionChanged.subscribe(e => emitted.push(e));
      fixture.componentRef.setInput('deselectOnReselect', true);

      component.onRowDeselected({data: row('r1')});

      expect(emitted).toEqual([{data: null, originalEvent: undefined}]);
    });
  });

  describe('click vs double-click disambiguation', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('emits rowClicked only after the 250ms window elapses', () => {
      const clicked: unknown[] = [];
      const doubleClicked: unknown[] = [];
      component.rowClicked.subscribe(e => clicked.push(e));
      component.rowDoubleClicked.subscribe(e => doubleClicked.push(e));
      const param = {data: row('r1'), e: {type: 'click'} as MouseEvent};

      component.checkClick(param);
      expect(clicked).toHaveLength(0);

      vi.advanceTimersByTime(250);

      expect(clicked).toEqual([param]);
      expect(doubleClicked).toHaveLength(0);
    });

    it('emits rowDoubleClicked and suppresses rowClicked for a second click inside the window', () => {
      const clicked: unknown[] = [];
      const doubleClicked: unknown[] = [];
      component.rowClicked.subscribe(e => clicked.push(e));
      component.rowDoubleClicked.subscribe(e => doubleClicked.push(e));
      const first = {data: row('r1'), e: {type: 'click'} as MouseEvent};
      const second = {data: row('r1'), e: {type: 'click'} as MouseEvent};

      component.checkClick(first);
      vi.advanceTimersByTime(100);
      component.checkClick(second);
      vi.advanceTimersByTime(500);

      expect(doubleClicked).toEqual([second]);
      expect(clicked).toHaveLength(0);
    });

    it('emits rowDoubleClicked immediately for a native dblclick event', () => {
      const doubleClicked: unknown[] = [];
      component.rowDoubleClicked.subscribe(e => doubleClicked.push(e));
      const param = {data: row('r1'), e: {type: 'dblclick'} as MouseEvent};

      component.checkClick(param);

      expect(doubleClicked).toEqual([param]);
    });
  });

  describe('keyboard navigation', () => {
    const data = [row('r1'), row('r2'), row('r3'), row('r4'), row('r5')];

    it('getCurrentIndex finds the single selected row', () => {
      fixture.componentRef.setInput('tableData', data);
      fixture.componentRef.setInput('selection', row('r3'));

      expect(component.getCurrentIndex()).toBe(2);
    });

    it('getCurrentIndex falls back to 0 without a single selection', () => {
      fixture.componentRef.setInput('tableData', data);

      expect(component.getCurrentIndex()).toBe(0);
    });

    it('moves selection forward and backward', () => {
      const emitted: {data: Row}[] = [];
      component.rowSelectionChanged.subscribe(e => emitted.push(e));
      fixture.componentRef.setInput('tableData', data);
      fixture.componentRef.setInput('selection', row('r2'));
      fixture.componentRef.setInput('noMoreData', true);

      component.incrementIndex(1);
      expect(emitted.at(-1).data.id).toBe('r3');

      component.incrementIndex(-1);
      expect(emitted.at(-1).data.id).toBe('r1');
    });

    it('selects the first row when nothing is selected', () => {
      const emitted: {data: Row}[] = [];
      component.rowSelectionChanged.subscribe(e => emitted.push(e));
      fixture.componentRef.setInput('tableData', data);
      fixture.componentRef.setInput('noMoreData', true);

      component.incrementIndex(1);

      expect(emitted.at(-1).data.id).toBe('r1');
    });

    it('emits nothing when stepping past the end', () => {
      const emitted: {data: Row}[] = [];
      component.rowSelectionChanged.subscribe(e => emitted.push(e));
      fixture.componentRef.setInput('tableData', data);
      fixture.componentRef.setInput('selection', row('r5'));
      fixture.componentRef.setInput('noMoreData', true);

      component.incrementIndex(1);

      expect(emitted).toHaveLength(0);
    });

    it('requests more data within 3 rows of the end', () => {
      const loadMore = vi.fn();
      component.loadMoreClicked.subscribe(loadMore);
      fixture.componentRef.setInput('tableData', data);
      fixture.componentRef.setInput('autoLoadMore', true);
      fixture.componentRef.setInput('selection', row('r4'));

      component.incrementIndex(1);

      expect(loadMore).toHaveBeenCalledTimes(1);
    });

    it('does not request more data when noMoreData is set', () => {
      const loadMore = vi.fn();
      component.loadMoreClicked.subscribe(loadMore);
      fixture.componentRef.setInput('tableData', data);
      fixture.componentRef.setInput('autoLoadMore', true);
      fixture.componentRef.setInput('noMoreData', true);
      fixture.componentRef.setInput('selection', row('r4'));

      component.incrementIndex(1);

      expect(loadMore).not.toHaveBeenCalled();
    });

    it('does not request more data far from the end', () => {
      const loadMore = vi.fn();
      component.loadMoreClicked.subscribe(loadMore);
      fixture.componentRef.setInput('tableData', data);
      fixture.componentRef.setInput('autoLoadMore', true);
      fixture.componentRef.setInput('selection', row('r1'));

      component.incrementIndex(1);

      expect(loadMore).not.toHaveBeenCalled();
    });
  });

  describe('column resize width redistribution', () => {
    const widths = () => component['visibleColumns']().map(c => c.style.width);

    beforeEach(() => {
      fixture.componentRef.setInput('columns', [
        col('a', {style: {width: '100px'}}),
        col('b', {style: {width: '100px'}})
      ]);
    });

    it('takes the delta from the following column, preserving total width', () => {
      component.updateColumnsWidth('a', 150, 50);

      expect(widths()).toEqual(['150px', '50px']);
    });

    it('gives width back to the following column when shrinking', () => {
      component.updateColumnsWidth('a', 60, -40);

      expect(widths()).toEqual(['60px', '140px']);
    });

    it('clamps the resized column to a 30px floor', () => {
      component.updateColumnsWidth('a', 10, -90);

      expect(component['visibleColumns']()[0].style.width).toBe('30px');
    });

    it('clamps the following column to 30px and absorbs the remainder', () => {
      fixture.componentRef.setInput('columns', [
        col('a', {style: {width: '100px'}}),
        col('b', {style: {width: '50px'}})
      ]);

      component.updateColumnsWidth('a', 130, 30);

      // b floors at 30px; a keeps 130 - 30 + 20 = 120px, so the pair still totals 150px.
      expect(widths()).toEqual(['120px', '30px']);
    });

    it('resizes the last column without touching any neighbour', () => {
      component.updateColumnsWidth('b', 200, 100);

      expect(widths()).toEqual(['100px', '200px']);
    });

    it('emits a columnResized event for every visible column', () => {
      const emitted: {columnId: string; widthPx: number}[] = [];
      component.columnResized.subscribe(e => emitted.push(e));

      component.updateColumnsWidth('a', 150, 50);

      expect(emitted).toEqual([
        {columnId: 'a', widthPx: 150},
        {columnId: 'b', widthPx: 50}
      ]);
    });
  });

  describe('header cell width tracking', () => {
    it('reports undefined for a column whose header cell has not reported a width yet', () => {
      expect(component.headerCellWidth(col('a'))).toBeUndefined();
    });

    it('reports the width reported by the header cell, in px', () => {
      component.setHeaderCellWidth('a', 123);

      expect(component.headerCellWidth(col('a'))).toBe('123px');
    });

    it('keeps widths of other columns independent', () => {
      component.setHeaderCellWidth('a', 100);
      component.setHeaderCellWidth('b', 200);

      expect(component.headerCellWidth(col('a'))).toBe('100px');
      expect(component.headerCellWidth(col('b'))).toBe('200px');
    });
  });

  describe('sort state', () => {
    it('reports the sort order for a column, and undefined for unsorted columns', () => {
      fixture.componentRef.setInput('sortFields', [
        {field: 'a', order: TABLE_SORT_ORDER.DESC}
      ]);

      expect(component.getOrder('a')).toBe(TABLE_SORT_ORDER.DESC);
      expect(component.getOrder('b')).toBeUndefined();
    });

    it('emits sortChanged with the shift modifier from a card-mode sort menu click', () => {
      const emitted: {field: string; isShift: boolean}[] = [];
      component.sortChanged.subscribe(e => emitted.push(e));

      component.sortItemClick({event: {shiftKey: true} as MouseEvent, itemValue: 'a'}, 'a');
      component.sortItemClick({event: {shiftKey: false} as MouseEvent, itemValue: 'b'}, 'b');

      expect(emitted).toEqual([
        {field: 'a', isShift: true},
        {field: 'b', isShift: false}
      ]);
    });
  });

  describe('load more throttling', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('emits immediately and only once per 1500ms window when autoLoadMore is off', () => {
      const loadMore = vi.fn();
      component.loadMoreClicked.subscribe(loadMore);

      component.loadMore();
      component.loadMore();
      component.loadMore();

      expect(loadMore).toHaveBeenCalledTimes(1);

      vi.advanceTimersByTime(1500);
      component.loadMore();

      expect(loadMore).toHaveBeenCalledTimes(2);
    });

    it('bypasses throttling when autoLoadMore is on', () => {
      const loadMore = vi.fn();
      component.loadMoreClicked.subscribe(loadMore);
      fixture.componentRef.setInput('autoLoadMore', true);

      component.loadMore();
      component.loadMore();

      expect(loadMore).toHaveBeenCalledTimes(2);
    });
  });

  describe('CSV export', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('columns', [
        col('name', {header: 'NAME'}),
        col('status', {header: 'STATUS'})
      ]);
    });

    it('maps rows onto column headers', () => {
      fixture.componentRef.setInput('tableData', [
        row('r1', {name: 'first', status: 'completed'}),
        row('r2', {name: 'second', status: 'failed'})
      ]);

      const csv = component.getTableCopy();

      expect(csv).toContain('NAME');
      expect(csv).toContain('STATUS');
      expect(csv).toContain('first');
      expect(csv).toContain('completed');
      expect(csv).toContain('second');
    });

    it('joins array values and strips newlines from strings', () => {
      fixture.componentRef.setInput('tableData', [
        row('r1', {tags: ['x', 'y'], name: 'line1\nline2'})
      ]);

      expect(component.preProcessRows([
        {field: 'tags', name: 'TAGS'},
        {field: 'name', name: 'NAME'}
      ] as never)).toEqual([{TAGS: 'x,y', NAME: 'line1line2'}]);
    });

    it('neutralises leading characters Excel would read as a formula', () => {
      fixture.componentRef.setInput('tableData', [row('r1', {name: '=SUM(A1:A2)'})]);

      expect(component.preProcessRows([{field: 'name', name: 'NAME'}] as never))
        .toEqual([{NAME: '\'=SUM(A1:A2)'}]);
    });

    it('passes non-string values through untouched', () => {
      fixture.componentRef.setInput('tableData', [row('r1', {cost: 42})]);

      expect(component.preProcessRows([{field: 'cost', name: 'COST'}] as never))
        .toEqual([{COST: 42}]);
    });

    it('substitutes an empty string for missing values', () => {
      fixture.componentRef.setInput('tableData', [row('r1')]);

      expect(component.preProcessRows([{field: 'nope', name: 'NOPE'}] as never))
        .toEqual([{NOPE: ''}]);
    });
  });

  describe('template slot registration', () => {
    it('routes each pTemplate name to its matching slot, defaulting unknown names to body', () => {
      const templates = [
        'body', 'card', 'sort-filter', 'checkbox', 'cardFilter', 'footer', 'rowexpansion'
      ].map(type => ({getType: () => type, template: `tpl-${type}`}));

      vi.spyOn(component, 'templates').mockReturnValue(templates as never);
      component.ngAfterContentInit();

      expect(component.bodyTemplate).toBe('tpl-body' as never);
      expect(component.cardTemplate).toBe('tpl-card' as never);
      expect(component.sortFilterTemplate).toBe('tpl-sort-filter' as never);
      expect(component.checkboxTemplate).toBe('tpl-checkbox' as never);
      expect(component.cardHeaderTemplate).toBe('tpl-cardFilter' as never);
      expect(component.footerTemplate).toBe('tpl-footer' as never);
      expect(component.rowExpansionTemplate).toBe('tpl-rowexpansion' as never);
    });

    it('falls back to the body slot for an unrecognised template name', () => {
      vi.spyOn(component, 'templates')
        .mockReturnValue([{getType: () => 'mystery', template: 'tpl-mystery'}] as never);

      component.ngAfterContentInit();

      expect(component.bodyTemplate).toBe('tpl-mystery' as never);
    });
  });

  describe('header configuration', () => {
    it('exposes the sort-filter header type for columns that opt in', () => {
      fixture.componentRef.setInput('columns', [
        col('a', {headerType: ColHeaderTypeEnum.sortFilter}),
        col('b', {headerType: ColHeaderTypeEnum.checkBox})
      ]);

      expect(component['visibleColumns']()[0].headerType).toBe(ColHeaderTypeEnum.sortFilter);
      expect(component['visibleColumns']()[1].headerType).toBe(ColHeaderTypeEnum.checkBox);
    });
  });

  describe('context menu', () => {
    it('emits rowRightClick with the originating event and row', () => {
      const emitted: {e: MouseEvent; rowData: Row; single?: boolean}[] = [];
      component.rowRightClick.subscribe(e => emitted.push(e));
      const originalEvent = {type: 'contextmenu'} as MouseEvent;
      const data = row('r1');

      component.openContext({originalEvent, data, single: true} as never);

      expect(emitted).toEqual([{e: originalEvent, rowData: data, single: true}]);
    });

    it('stays silent when nothing is listening for rowRightClick', () => {
      expect(() => component.openContext({
        originalEvent: {} as MouseEvent,
        data: row('r1')
      } as never)).not.toThrow();
    });
  });

  describe('row count', () => {
    it('prefers the length of tableData over the rowsNumber input', () => {
      fixture.componentRef.setInput('rowsNumber', 10);
      fixture.componentRef.setInput('tableData', [row('r1'), row('r2')]);

      expect(component['currRowsNumber']()).toBe(2);
    });

    it('falls back to rowsNumber before any data arrives', () => {
      fixture.componentRef.setInput('rowsNumber', 25);

      expect(component['currRowsNumber']()).toBe(25);
    });
  });
});
