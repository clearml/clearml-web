import {ChangeDetectorRef, Component, inject, input, viewChild} from '@angular/core';
import {NgTemplateOutlet} from '@angular/common';
import {CDK_VIRTUAL_SCROLL_VIEWPORT, CdkVirtualScrollViewport} from '@angular/cdk/scrolling';
import {MatTable, MatTableModule} from '@angular/material/table';
import {MatButton} from '@angular/material/button';
import {MatIcon} from '@angular/material/icon';
import {NgxResize} from 'ngxtension/resize';
import {ColHeaderTypeEnum} from '../table.consts';
import {ResizableColumnDirective} from '../resizable-column.directive';
import {ReorderableColumnDirective} from '../reorderable-column.directive';
import {MultiLineTooltipComponent} from '@common/shared/components/multi-line-tooltip/multi-line-tooltip.component';
import {MenuComponent} from '@common/shared/ui-components/panel/menu/menu.component';
import {MenuItemComponent} from '@common/shared/ui-components/panel/menu-item/menu-item.component';
import type {TableComponent} from '../table.component';

/**
 * Internal renderer for `sm-table`. **Not part of the public API** — always use `sm-table`.
 *
 * This exists for one structural reason: `CdkTable` discovers its virtual-scroll viewport by
 * injecting `CDK_VIRTUAL_SCROLL_VIEWPORT`, so the `<table>` must be a real DOM *descendant* of
 * `<cdk-virtual-scroll-viewport>`. Angular resolves that injection at a template's declaration
 * site, so wrapping the table via `ngTemplateOutlet` would not work — the table has to be
 * written inside the viewport element. Factoring the table out into this child lets `sm-table`
 * mount it under either a viewport (virtual scrolling) or a plain scroll container, without
 * duplicating the whole table markup in two `@if` branches.
 *
 * Rather than re-declaring ~40 inputs, the parent passes itself as `host`; this component reads
 * the parent's signals and calls its methods directly.
 */
@Component({
  selector: 'sm-table-view',
  templateUrl: './table-view.component.html',
  styleUrls: ['./table-view.component.scss'],
  // CdkTable injects CDK_VIRTUAL_SCROLL_VIEWPORT with `{host: true}`, so its lookup stops at this
  // component's host element and never reaches the viewport one level further up. Re-providing the
  // token here — resolved from the real ancestor viewport, or null when there isn't one — is what
  // lets the table virtualize while still living in a child component. Without this the table
  // silently renders every row.
  // `viewProviders`, not `providers`: the <table> is a *view* child of this component, and an
  // `{host: true}` injection from a view child only reaches viewProviders on the host element.
  viewProviders: [
    {
      provide: CDK_VIRTUAL_SCROLL_VIEWPORT,
      useFactory: () => inject(CdkVirtualScrollViewport, {optional: true, skipSelf: true})
    }
  ],
  imports: [
    MatTableModule,
    NgTemplateOutlet,
    ResizableColumnDirective,
    ReorderableColumnDirective,
    MultiLineTooltipComponent,
    MenuComponent,
    MenuItemComponent,
    MatButton,
    MatIcon,
    NgxResize
  ]
})
export class TableViewComponent<D extends {id: string}> {
  /** The owning `sm-table`. Typed loosely to avoid a circular compile-time dependency. */
  readonly host = input.required<TableComponent<D>>();

  readonly table = viewChild(MatTable);

  protected readonly colHeaderTypeEnum = ColHeaderTypeEnum;

  /** Synthetic column ids for the card layout, slack filler, context button and expansion detail. */
  protected readonly CARD_COL = '__card__';
  protected readonly FILLER_COL = '__filler__';
  protected readonly CONTEXT_COL = '__context__';
  protected readonly EXPANSION_COL = '__expansion__';

  private readonly cdr = inject(ChangeDetectorRef);

  /**
   * With `recycleRows` (always on under virtual scroll) CdkTable reuses detached row views: a row
   * scrolled back into view gets a cached view whose `context.$implicit` is reassigned in place.
   * CdkTable only calls `markForCheck()` when it *creates* a view, and the row/cell templates are
   * declared here, in an OnPush view — so a recycled row kept rendering the data it showed
   * before, until an unrelated data change re-checked this view (DAG-21005: sorted rows came back
   * out of order after scrolling down and up). Mark this view dirty whenever rows are rendered.
   */
  protected onRowsRendered() {
    this.cdr.markForCheck();
  }
}
