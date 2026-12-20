import {Component, signal} from '@angular/core';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideMockStore} from '@ngrx/store/testing';

import {BaseTableView} from './base-table-view';

/**
 * Acceptance suite for the shared table base class that all 10 feature tables extend.
 *
 * `BaseTableView` is an abstract `@Directive` that reaches its data through string-keyed
 * indirection (`entitiesKey` / `selectedEntitiesKey`), so the tests drive it through a
 * concrete host. Nothing here touches the table's rendering, so the suite is independent of the
 * Angular Material / CDK Table implementation.
 */

interface Entity {
  id: string;
}

const e = (id: string): Entity => ({id});
const ids = (list: Entity[]) => list.map(item => item.id);

@Component({
  selector: 'sm-test-table-view',
  template: ''
})
class TestTableViewComponent extends BaseTableView {
  entities = signal<Entity[]>([e('r1'), e('r2'), e('r3'), e('r4'), e('r5')]);
  selectedEntities = signal<Entity[]>([]);

  emitted: Entity[][] = [];
  contextMenuCalls: unknown[] = [];

  constructor() {
    super();
    this.entitiesKey = 'entities';
    this.selectedEntitiesKey = 'selectedEntities';
  }

  emitSelection(selection: Entity[]): void {
    this.emitted.push(selection);
  }

  openContextMenu(data: {e: Event; rowData: unknown; single?: boolean; backdrop?: boolean}): void {
    this.contextMenuCalls.push(data);
  }

  // widen visibility so the specs can drive the protected range helpers directly
  selectRange(change: {value: boolean; event: Event}, entity: Entity) {
    return this.getSelectionRange(change, entity);
  }

  deselectRange(change: {value: boolean; event: Event}, entity: Entity) {
    return this.getDeselectionRange(change, entity);
  }

  state() {
    return this.selectionState();
  }

  indeterminate() {
    return this.selectionIndeterminate();
  }
}

const shift = (shiftKey: boolean) => ({value: true, event: {shiftKey} as unknown as Event});

describe('BaseTableView', () => {
  let component: TestTableViewComponent;
  let fixture: ComponentFixture<TestTableViewComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestTableViewComponent],
      providers: [provideMockStore({})]
    }).compileComponents();

    fixture = TestBed.createComponent(TestTableViewComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('selectionState', () => {
    it('is None when nothing is selected', () => {
      expect(component.state()).toBe('None');
      expect(component.indeterminate()).toBe(false);
    });

    it('is Partial when some rows are selected', () => {
      component.selectedEntities.set([e('r2')]);

      expect(component.state()).toBe('Partial');
      expect(component.indeterminate()).toBe(true);
    });

    it('is All when every row in view is selected', () => {
      component.selectedEntities.set([e('r1'), e('r2'), e('r3'), e('r4'), e('r5')]);

      expect(component.state()).toBe('All');
      expect(component.indeterminate()).toBe(false);
    });

    it('is All when the selection is a superset of the rows in view', () => {
      component.selectedEntities.set([
        e('r1'), e('r2'), e('r3'), e('r4'), e('r5'), e('off-screen')
      ]);

      expect(component.state()).toBe('All');
    });

    it('is Partial rather than All when there are no rows in view', () => {
      component.entities.set([]);
      component.selectedEntities.set([e('stale')]);

      expect(component.state()).toBe('Partial');
    });

    it('keeps the header checkbox control in sync with the selection state', () => {
      fixture.detectChanges();
      expect(component.selectionChecked.value).toBe(false);

      component.selectedEntities.set([e('r2')]);
      fixture.detectChanges();
      expect(component.selectionChecked.value).toBe(true);

      component.selectedEntities.set([]);
      fixture.detectChanges();
      expect(component.selectionChecked.value).toBe(false);
    });
  });

  describe('headerCheckboxClicked', () => {
    it('selects every row in view when nothing is selected', () => {
      component.headerCheckboxClicked();

      expect(ids(component.emitted[0])).toEqual(['r1', 'r2', 'r3', 'r4', 'r5']);
    });

    it('preserves already-selected rows that are outside the current view', () => {
      component.entities.set([e('r1'), e('r2')]);
      component.selectedEntities.set([]);

      component.headerCheckboxClicked();

      expect(ids(component.emitted[0])).toEqual(['r1', 'r2']);
    });

    it('clears the selection when rows are already selected', () => {
      component.selectedEntities.set([e('r2')]);

      component.headerCheckboxClicked();

      expect(component.emitted[0]).toEqual([]);
    });

    it('clears the selection when everything is selected', () => {
      component.selectedEntities.set([e('r1'), e('r2'), e('r3'), e('r4'), e('r5')]);

      component.headerCheckboxClicked();

      expect(component.emitted[0]).toEqual([]);
    });
  });

  describe('getSelectionRange', () => {
    it('returns just the clicked row without shift', () => {
      expect(ids(component.selectRange(shift(false), e('r2')))).toEqual(['r2']);
    });

    it('returns just the clicked row when shift is held but no anchor exists', () => {
      expect(ids(component.selectRange(shift(true), e('r3')))).toEqual(['r3']);
    });

    it('extends forward from the anchor, excluding the anchor itself', () => {
      component.selectRange(shift(false), e('r2'));

      expect(ids(component.selectRange(shift(true), e('r4')))).toEqual(['r3', 'r4']);
    });

    it('extends backward from the anchor, excluding the anchor itself', () => {
      component.selectRange(shift(false), e('r4'));

      expect(ids(component.selectRange(shift(true), e('r2')))).toEqual(['r2', 'r3']);
    });

    it('moves the anchor to the most recently clicked row', () => {
      component.selectRange(shift(false), e('r1'));
      component.selectRange(shift(true), e('r3'));

      // anchor is now r3, so a shift-click on r5 starts after r3
      expect(ids(component.selectRange(shift(true), e('r5')))).toEqual(['r4', 'r5']);
    });

    it('returns an empty range for a shift-click on the anchor itself', () => {
      component.selectRange(shift(false), e('r3'));

      expect(ids(component.selectRange(shift(true), e('r3')))).toEqual([]);
    });
  });

  describe('getDeselectionRange', () => {
    it('returns just the clicked row id without shift', () => {
      expect(component.deselectRange(shift(false), e('r2'))).toEqual(['r2']);
    });

    it('extends forward from the anchor, excluding the anchor', () => {
      component.deselectRange(shift(false), e('r2'));

      expect(component.deselectRange(shift(true), e('r4'))).toEqual(['r3', 'r4']);
    });

    it('extends backward from the anchor, including the anchor', () => {
      component.deselectRange(shift(false), e('r4'));

      expect(component.deselectRange(shift(true), e('r2'))).toEqual(['r2', 'r3', 'r4']);
    });

    it('anchors on the last selection when no deselection has happened yet', () => {
      component.selectRange(shift(false), e('r2'));

      expect(component.deselectRange(shift(true), e('r4'))).toEqual(['r3', 'r4']);
    });

    it('prefers the last deselected row over the last selected row as anchor', () => {
      component.selectRange(shift(false), e('r1'));
      component.deselectRange(shift(false), e('r3'));

      // anchor is r3 (last deselect), not r1 (last select)
      expect(component.deselectRange(shift(true), e('r5'))).toEqual(['r4', 'r5']);
    });
  });

  describe('tableSortFieldsObject', () => {
    it('is an empty map when no sort fields are set', () => {
      expect(component['tableSortFieldsObject']()).toEqual({});
    });

    it('keys sort fields by field name, recording index and normalised direction', () => {
      fixture.componentRef.setInput('tableSortFields', [
        {field: 'name', order: 1},
        {field: 'status', order: -1}
      ]);

      expect(component['tableSortFieldsObject']()).toEqual({
        name: {index: 0, field: 'name', order: 1},
        status: {index: 1, field: 'status', order: -1}
      });
    });

    it('normalises any positive order to ascending and any other to descending', () => {
      fixture.componentRef.setInput('tableSortFields', [
        {field: 'a', order: 5},
        {field: 'b', order: 0}
      ]);

      expect(component['tableSortFieldsObject']()['a'].order).toBe(1);
      expect(component['tableSortFieldsObject']()['b'].order).toBe(-1);
    });
  });

  describe('filter changes', () => {
    it('emits filterChanged and does not throw without a rendered table', () => {
      const emitted: unknown[] = [];
      component.filterChanged.subscribe(event => emitted.push(event));
      const column = {id: 'status'} as never;

      expect(() => component.tableFilterChanged(column, {value: ['completed']})).not.toThrow();
      expect(emitted).toEqual([{col: column, value: ['completed'], andFilter: undefined}]);
    });

    it('forwards the andFilter flag', () => {
      const emitted: {andFilter?: boolean}[] = [];
      component.filterChanged.subscribe(event => emitted.push(event));

      component.tableFilterChanged({id: 'tags'} as never, {value: ['a'], andFilter: true});

      expect(emitted[0].andFilter).toBe(true);
    });

    it('records per-column search values and only notifies for async filters', () => {
      const emitted: unknown[] = [];
      component.filterSearchChanged.subscribe(event => emitted.push(event));

      component.searchValueChanged({value: 'abc'}, 'name');
      expect(component.searchValues['name']).toBe('abc');
      expect(emitted).toHaveLength(0);

      component.searchValueChanged({value: 'xyz'}, 'status', true);
      expect(component.searchValues['status']).toBe('xyz');
      expect(emitted).toEqual([{colId: 'status', value: {value: 'xyz'}}]);
    });
  });

  describe('sortOptionsList', () => {
    it('sorts currently-filtered values to the front, leaving the input array untouched', () => {
      const list = [
        {label: 'c', value: 'c'},
        {label: 'a', value: 'a'},
        {label: 'b', value: 'b'}
      ];

      const sorted = component.sortOptionsList(list, ['b']);

      expect(sorted.map(o => o.value)[0]).toBe('b');
      expect(list.map(o => o.value)).toEqual(['c', 'a', 'b']);
    });
  });

  describe('teardown', () => {
    /**
     * KNOWN BUG (pre-existing, base-table-view.ts:85-87).
     *
     * The `destroyRef.onDestroy` callback emits `resetFilterOptions`, but by the time it runs
     * the `OutputRef` is already torn down, so Angular swallows the emit and logs NG0953.
     * The two real listeners — experiments.component.html:116 and models.component.html:85,
     * both calling `resetTablesFilterOptions()` — therefore never fire on navigation away.
     *
     * This test pins the current (broken) behaviour so the migration is a like-for-like
     * comparison. Fixing it is a separate change: emit before teardown rather than inside
     * the onDestroy callback.
     */
    it('does not actually deliver resetFilterOptions on destroy (see NG0953 above)', () => {
      const reset = vi.fn();
      component.resetFilterOptions.subscribe(reset);

      fixture.destroy();

      expect(reset).not.toHaveBeenCalled();
    });
  });
});
