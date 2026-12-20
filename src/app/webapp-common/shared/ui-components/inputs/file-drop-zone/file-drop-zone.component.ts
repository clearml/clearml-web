import {Component, computed, ElementRef, input, output, signal, viewChild} from '@angular/core';
import {MatButton, MatIconButton} from '@angular/material/button';
import {MatIcon} from '@angular/material/icon';
import {FileSizePipe} from '@common/shared/pipes/filesize.pipe';
import {TooltipDirective} from '@common/shared/ui-components/indicators/tooltip/tooltip.directive';

/**
 * The `data-id` to put on each slot of the zone.
 *
 * Supplied per host rather than derived from a prefix, because the two dialogs
 * using this were written before it existed and their ids do not share a
 * pattern (`skillUploadFileName` beside `addFileName`). An external test system
 * selects on them and they may not be renamed, so the component bends to the
 * ids rather than the other way round.
 *
 * A slot left out simply renders no `data-id`.
 */
export interface FileDropZoneDataIds {
  zone?: string;
  fileInput?: string;
  folderInput?: string;
  /** The "Drop a file here" prompt, shown while nothing is picked. */
  label?: string;
  browseFile?: string;
  browseFolder?: string;
  /** The `<ul>` of picked files. */
  list?: string;
  /** "3 files · 1.2 MB". */
  count?: string;
  name?: string;
  size?: string;
  remove?: string;
  clear?: string;
  hint?: string;
  info?: string;
  /** A message under a picked file's row (see `fileErrors`). */
  error?: string;
}

/**
 * A drag-and-drop file target that doubles as the picked-file list.
 *
 * Extracted from the Add File dialog so the Add Skill dialog could have the
 * same one rather than a second implementation of it; both now render this.
 * The zone is also the slot the picked files appear in, which is what keeps a
 * dialog from changing height between "nothing picked" and "three picked".
 *
 * STATELESS apart from the drag highlight. The picked files live on the host,
 * because the two hosts do different things with a new selection — the skills
 * dialog runs client-side pre-flight validation on it, the files dialog clears
 * its errors — and a copy in here would be a second answer to "what is about to
 * be uploaded".
 *
 * `info` is rendered as a multiline tooltip on an info icon rather than as text
 * in the zone: the rules it carries are worth reading once, and worth having
 * out of the way on every subsequent visit.
 */
@Component({
  selector: 'sm-file-drop-zone',
  templateUrl: './file-drop-zone.component.html',
  styleUrls: ['./file-drop-zone.component.scss'],
  imports: [MatButton, MatIconButton, MatIcon, FileSizePipe, TooltipDirective]
})
export class FileDropZoneComponent {
  /** What is currently picked. Owned by the host; this only renders it. */
  files = input<File[]>([]);
  /** `accept` for the file input — a picker convenience, never a check. */
  accept = input('*');
  multiple = input(true);
  /** Adds a second button that picks a whole folder. */
  allowFolder = input(false);
  /** The prompt shown while nothing is picked. */
  label = input('Drop a file here');
  browseFileLabel = input('BROWSE A FILE');
  browseFolderLabel = input('BROWSE A FOLDER');
  /** One short line inside the zone, always visible. */
  hint = input('');
  /**
   * The longer explanation, as a multiline tooltip on an info icon. Newlines
   * are preserved — the tooltip carries the `break-line` class.
   */
  info = input('');
  /** Suppresses every affordance while an upload is in flight. */
  disabled = input(false);
  /**
   * Messages to show under a picked file's row, keyed by the File itself rather than
   * by its position or name, so removing another row cannot move them. A row with
   * any is marked invalid. The host decides what they are - the zone only shows them.
   */
  fileErrors = input<ReadonlyMap<File, string[]>>(new Map());
  dataIds = input<FileDropZoneDataIds>({});

  /** A new selection, REPLACING what was picked before. */
  filesPicked = output<File[]>();
  fileRemoved = output<number>();
  cleared = output<void>();

  private readonly fileInput = viewChild<ElementRef<HTMLInputElement>>('fileInput');
  private readonly folderInput = viewChild<ElementRef<HTMLInputElement>>('folderInput');

  protected readonly dragging = signal(false);

  protected readonly hasFiles = computed(() => this.files().length > 0);
  protected readonly totalSize = computed(() =>
    this.files().reduce((sum, file) => sum + file.size, 0));

  /**
   * What a picked file is listed under: its path relative to the folder that
   * was picked, when there was one.
   *
   * `webkitRelativePath` is set only by a directory picker and is empty
   * otherwise, so this needs no flag — and keeping it is what stops two
   * subfolders' `q3.md` collapsing onto one another in a flat list.
   */
  protected readonly rows = computed(() => this.files().map((file, index) => ({
    index,
    file,
    name: file.webkitRelativePath || file.name
  })));

  /**
   * Open the file picker from outside — what a host's own "Change selection"
   * button calls, so that button can sit below the zone rather than inside it.
   */
  browseFiles() {
    this.fileInput()?.nativeElement.click();
  }

  /** As {@link browseFiles}, for the folder picker. */
  browseFolder() {
    this.folderInput()?.nativeElement.click();
  }

  protected picked(event: Event) {
    const input = event.target as HTMLInputElement;
    this.filesPicked.emit(Array.from(input.files ?? []));
    // Reset so re-picking the same file or folder still fires `change`.
    input.value = '';
  }

  protected dragOver(event: DragEvent) {
    event.preventDefault();
    if (!this.disabled()) {
      this.dragging.set(true);
    }
  }

  protected dragLeave(event: DragEvent) {
    event.preventDefault();
    this.dragging.set(false);
  }

  protected dropped(event: DragEvent) {
    event.preventDefault();
    this.dragging.set(false);
    if (this.disabled()) {
      return;
    }
    const dropped = Array.from(event.dataTransfer?.files ?? []);
    // A single-file zone takes the first of a multi-file drop rather than
    // rejecting the drop outright: the user's intent is unambiguous, and an
    // error for something the picker would not have let them do reads as a bug.
    this.filesPicked.emit(this.multiple() ? dropped : dropped.slice(0, 1));
  }
}
