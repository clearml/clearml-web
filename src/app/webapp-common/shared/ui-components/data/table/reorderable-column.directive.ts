import {Directive, ElementRef, computed, inject, input, output, signal} from '@angular/core';
import {RESIZER_CLASS} from './resizable-column.directive';

/**
 * Column reordering for `sm-table`, replacing PrimeNG's `pReorderableColumn`.
 *
 * Uses the native HTML5 drag-and-drop API rather than `@angular/cdk/drag-drop`. CDK's
 * `cdkDropList` collects its items as *content children* of the list element, but Material renders
 * header cells through a cell outlet — so the `<th>`s are DOM children of the header row while
 * belonging to a different template. The drop list therefore registers zero items and nothing
 * reorders. Native DnD has no such coupling, and it preserves the interaction the previous
 * implementation had.
 *
 * The column id travels in the drag's `DataTransfer` so the drop can identify its source. The
 * module-level `draggedColumnId` below exists only for the *visuals*: `dataTransfer` is
 * deliberately unreadable during `dragover` for security reasons, so it is the only way to know
 * which column is in flight while deciding what to highlight. Only one drag can be in progress at
 * a time, so a single shared signal is sufficient.
 */
const MIME = 'text/plain';

const draggedColumnId = signal<string | null>(null);

@Directive({
  selector: '[smReorderableColumn]',
  host: {
    '[attr.draggable]': 'disabled() ? null : "true"',
    '[class.column-dragging]': 'isDragging()',
    '[class.drop-target-before]': 'dropSide() === "before"',
    '[class.drop-target-after]': 'dropSide() === "after"',
    '(dragstart)': 'onDragStart($event)',
    '(dragover)': 'onDragOver($event)',
    '(dragleave)': 'onDragLeave()',
    '(drop)': 'onDrop($event)',
    '(dragend)': 'onDragEnd()'
  }
})
export class ReorderableColumnDirective {
  private readonly host = inject<ElementRef<HTMLTableCellElement>>(ElementRef);

  readonly columnId = input.required<string>({alias: 'smReorderableColumn'});
  readonly disabled = input(false, {alias: 'smReorderableColumnDisabled'});

  /** `after` is true when the pointer was released past the target's horizontal midpoint. */
  readonly reordered = output<{sourceId: string; targetId: string; after: boolean}>();

  private readonly side = signal<'before' | 'after' | null>(null);

  protected readonly dropSide = this.side.asReadonly();
  protected readonly isDragging = computed(() => draggedColumnId() === this.columnId());

  protected onDragStart(event: DragEvent) {
    // A drag that begins on the resize handle is a resize, not a reorder.
    if (this.disabled() || (event.target instanceof Element && event.target.closest(`.${RESIZER_CLASS}`))) {
      event.preventDefault();
      return;
    }
    event.dataTransfer?.setData(MIME, this.columnId());
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
    }
    draggedColumnId.set(this.columnId());
  }

  protected onDragOver(event: DragEvent) {
    // Nothing to indicate when hovering the column being dragged.
    if (this.disabled() || draggedColumnId() === this.columnId()) {
      return;
    }
    // Required for the element to be a valid drop target.
    event.preventDefault();
    this.side.set(this.sideFor(event));
  }

  protected onDragLeave() {
    this.side.set(null);
  }

  protected onDrop(event: DragEvent) {
    if (this.disabled()) {
      return;
    }
    event.preventDefault();
    const sourceId = event.dataTransfer?.getData(MIME);
    const after = this.sideFor(event) === 'after';
    this.side.set(null);
    draggedColumnId.set(null);
    if (sourceId && sourceId !== this.columnId()) {
      this.reordered.emit({sourceId, targetId: this.columnId(), after});
    }
  }

  protected onDragEnd() {
    this.side.set(null);
    draggedColumnId.set(null);
  }

  private sideFor(event: DragEvent): 'before' | 'after' {
    const rect = this.host.nativeElement.getBoundingClientRect();
    return event.clientX > rect.left + rect.width / 2 ? 'after' : 'before';
  }
}
