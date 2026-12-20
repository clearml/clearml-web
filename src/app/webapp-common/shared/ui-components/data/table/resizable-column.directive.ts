import {Directive, ElementRef, OnDestroy, inject, input, output} from '@angular/core';
import {cloneItemIntoDummy} from '@common/shared/utils/shared-utils';

/** Class on the grab handle. Declared in the table template, not created here — see below. */
export const RESIZER_CLASS = 'sm-table-column-resizer';

/**
 * Column resizing for `sm-table`, previously a subclass of PrimeNG's `ResizableColumn`.
 *
 * Applied to a `<th>`. Events are delegated from the header cell rather than bound to the handle
 * directly, because the handle is rendered by the table template: a handle created with
 * `document.createElement` never receives Angular's emulated-encapsulation attribute, so scoped
 * CSS cannot match it and it silently collapses to 0×0 — an unhittable drag target.
 *
 * The directive never mutates column widths itself; it only reports the delta. Widths flow back
 * through the `columns` input after the consumer persists them (see `TableComponent.colResize`).
 */
@Directive({
  selector: '[smResizableColumn]',
  host: {
    '[class.resize-enabled]': '!disabled()',
    '[class.resize-disabled]': 'disabled()',
    '(pointerdown)': 'onPointerDown($event)',
    '(dblclick)': 'onDoubleClick($event)'
  }
})
export class ResizableColumnDirective implements OnDestroy {
  private readonly host = inject<ElementRef<HTMLTableCellElement>>(ElementRef);

  readonly disabled = input(false, {alias: 'smResizableColumnDisabled'});

  /** Emitted on pointer release. `element` is the resized `<th>`; `delta` may be negative. */
  readonly resized = output<{delta: number; element: HTMLElement}>();

  private guide: HTMLDivElement;
  private startX: number = null;

  ngOnDestroy(): void {
    this.endDrag();
  }

  private isHandle(target: EventTarget): boolean {
    return target instanceof Element && !!target.closest(`.${RESIZER_CLASS}`);
  }

  protected onPointerDown(event: PointerEvent) {
    if (this.disabled() || !this.isHandle(event.target)) {
      return;
    }
    // Keep the header's own handlers (sort, column drag) out of a resize gesture.
    event.preventDefault();
    event.stopPropagation();

    this.startX = event.pageX;
    // Listen on the window: the pointer leaves the 6px handle almost immediately, and relying on
    // pointer capture alone silently drops the gesture.
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    this.showGuide(event.pageX);
  }

  private onPointerMove = (event: PointerEvent) => {
    if (this.startX !== null) {
      this.moveGuide(event.pageX);
    }
  };

  private onPointerUp = (event: PointerEvent) => {
    if (this.startX === null) {
      return;
    }
    const delta = event.pageX - this.startX;
    this.endDrag();
    if (delta) {
      this.resized.emit({delta, element: this.host.nativeElement});
    }
  };

  private endDrag() {
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    this.startX = null;
    this.removeGuide();
  }

  /** Vertical guide line spanning the table while dragging. */
  private showGuide(pageX: number) {
    const table = this.tableElement();
    if (!table) {
      return;
    }
    const guide = document.createElement('div');
    guide.className = 'sm-table-column-resizer-helper';
    guide.style.position = 'absolute';
    guide.style.width = '1px';
    guide.style.height = `${table.offsetHeight}px`;
    guide.style.background = 'var(--color-primary, #1a77bd)';
    guide.style.zIndex = '1000';
    guide.style.pointerEvents = 'none';
    document.body.appendChild(guide);
    this.guide = guide;
    this.moveGuide(pageX);
  }

  private moveGuide(pageX: number) {
    if (!this.guide) {
      return;
    }
    const rect = this.tableElement()?.getBoundingClientRect();
    this.guide.style.left = `${pageX}px`;
    this.guide.style.top = `${(rect?.top ?? 0) + window.scrollY}px`;
  }

  private removeGuide() {
    this.guide?.remove();
    this.guide = null;
  }

  private tableElement(): HTMLElement | null {
    return this.host.nativeElement.closest('table');
  }

  /**
   * Auto-fit: measure the widest rendered cell in this column by cloning the header and every
   * body cell into an off-flow container, then report the delta needed to reach that width.
   */
  protected onDoubleClick(event: MouseEvent) {
    if (this.disabled() || !this.isHandle(event.target)) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();

    const delta = this.measureContentWidth() - this.host.nativeElement.offsetWidth;
    if (delta) {
      this.resized.emit({delta, element: this.host.nativeElement});
    }
  }

  private measureContentWidth(): number {
    const table = this.tableElement();
    if (!table) {
      return this.host.nativeElement.offsetWidth;
    }
    const index = this.host.nativeElement.cellIndex;

    const dummy = document.createElement('span');
    dummy.style.position = 'fixed';
    dummy.style.visibility = 'hidden';
    // Attach inside the table so inherited font/padding rules apply to the clones.
    table.appendChild(dummy);

    cloneItemIntoDummy(this.host.nativeElement, dummy);
    for (const row of Array.from(table.getElementsByTagName('tr'))) {
      const cells = row.getElementsByTagName('td');
      if (cells.length > index) {
        cloneItemIntoDummy(cells.item(index), dummy);
      }
    }

    const width = dummy.offsetWidth;
    dummy.remove();
    return width;
  }
}
