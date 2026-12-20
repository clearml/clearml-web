import {Component, computed, inject, signal, viewChild} from '@angular/core';
import {MAT_DIALOG_DATA, MatDialogRef} from '@angular/material/dialog';
import {MatButton} from '@angular/material/button';
import {MatProgressBarModule} from '@angular/material/progress-bar';
import {MatRadioButton, MatRadioGroup} from '@angular/material/radio';
import {Observable} from 'rxjs';
import {DialogTemplateComponent} from '@common/shared/ui-components/overlay/dialog-template/dialog-template.component';
import {
  FileDropZoneComponent,
  FileDropZoneDataIds
} from '@common/shared/ui-components/inputs/file-drop-zone/file-drop-zone.component';
import {
  parseSkillUploadErrors,
  SkillUploadEntry,
  SkillUploadError,
  skillUploadLabels,
  validateSkillUploadFiles
} from '@common/shared/skills/skill.model';

/** A rejection reason, resolved to the selected file it is about — `null` when none. */
interface AttachedUploadError extends SkillUploadError {
  target: File | null;
}

export interface SkillUploadDialogConfig {
  title: string;
  /**
   * One short line saying what this surface accepts.
   *
   * Belongs to the FILE-PICKER pane only. It describes what to pick — package
   * shapes, limits — none of which applies to pasted text, where the box's own
   * label and placeholder say what is wanted.
   *
   * Rendered as the lead-in of the drop zone's info tooltip rather than as text
   * above it: it is read once, and the space it took is what the drop target
   * needs.
   */
  hint?: string;
  /**
   * The rules that apply to picking a file, one per line. Shown as bullets
   * under {@link hint} in the same tooltip, and belonging to the file-picker
   * pane for the reason {@link hint} gives.
   *
   * Kept separate from {@link hint} rather than run into it as prose: these are things a
   * reader needs to scan and check off before picking a file, and a paragraph of them
   * reads as something to skip.
   */
  hintPoints?: string[];
  /** `accept` attribute for the file input, e.g. `.zip,.md`. */
  accept: string;
  multiple?: boolean;
  /**
   * Performs the upload. Supplied by the calling surface so this dialog stays free of
   * any project-specific API service — webapp-common is imported by webapp,
   * backoffice and customer-hub alike and cannot reach `~/`.
   */
  upload: (files: File[]) => Observable<SkillUploadEntry[]>;
  /**
   * Turns on a "Paste text" source alongside the file picker — an Upload / Paste
   * radio choice — for a surface where a user authors a skill rather than having
   * one to hand.
   *
   * OPT-IN so the surfaces that did not ask for it are unchanged: without this the
   * dialog renders exactly as before, with no source choice at all.
   *
   * The pasted document is posted through the very same {@link upload} callback, as a
   * single file named {@link fileName} — the server already accepts a bare SKILL.md,
   * so paste needs no second endpoint and no second code path to drift from.
   */
  paste?: {
    /** Label above the box, e.g. "Paste your skill". */
    label: string;
    /**
     * Shown in the empty box. A PLACEHOLDER rather than prefilled content: the pane's
     * job is to receive something the user already has, and a sample they must
     * select-all-and-delete first is in the way. It still shows the shape.
     */
    placeholder?: string;
    /** The name the pasted text is posted under. */
    fileName: string;
  };
}

/**
 * File-picker + result dialog shared by all three skills surfaces.
 *
 * Validation is server-side by design (DAG-20243: "validation is server-side and the
 * UI renders the per-skill rejection errors verbatim"), so this deliberately does no
 * structural checking of its own beyond the `accept` filter — a client-side guess at
 * what makes a valid skill package would drift from the server's rules. The two limits
 * that need no package inspection (per-file size, files per upload) are the exception:
 * they are checked on selection, in the server's own wording, so an over-limit pick is
 * refused before any bytes are sent.
 *
 * Rejection reasons are rendered against the file rows they name; anything not tied to
 * a listed file goes to a general error area below the list.
 *
 * Collisions are not confirmed: uploading an existing skill name force-overrides it
 * (last write wins), which is the documented update path. The result list marks which
 * entries replaced an existing skill.
 */
@Component({
  selector: 'sm-skill-upload-dialog',
  templateUrl: './skill-upload-dialog.component.html',
  styleUrls: ['./skill-upload-dialog.component.scss'],
  imports: [DialogTemplateComponent, MatButton, MatProgressBarModule, MatRadioGroup, MatRadioButton, FileDropZoneComponent]
})
export class SkillUploadDialogComponent {
  protected readonly config = inject<SkillUploadDialogConfig>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<SkillUploadDialogComponent>>(MatDialogRef);

  private readonly dropZone = viewChild(FileDropZoneComponent);

  protected readonly files = signal<File[]>([]);
  /** Which pane is showing. Only ever `paste` when `config.paste` is set. */
  protected readonly tab = signal<'upload' | 'paste'>('upload');
  protected readonly pasted = signal('');
  protected readonly uploading = signal(false);
  protected readonly installed = signal<SkillUploadEntry[] | null>(null);
  /**
   * The documented size/count limits, checked on selection so an over-limit pick is
   * blocked before any bytes are sent. Derived from the selection, so removing the
   * offending file clears its error.
   */
  protected readonly preflightErrors = computed(() => {
    const files = this.toSend();
    return this.attachTo(validateSkillUploadFiles(files), files);
  });
  /**
   * The server's rejection of the last upload, pinned to the File objects it was about
   * rather than to their labels: removing one of two `SKILL.md` files renumbers the
   * labels, but not the errors already shown against the other row.
   */
  private readonly rejection = signal<AttachedUploadError[]>([]);
  private readonly allErrors = computed(() => [...this.preflightErrors(), ...this.rejection()]);
  protected readonly errorsByFile = computed(() => this.allErrors().reduce((acc, error) => {
    if (error.target) {
      acc.set(error.target, [...(acc.get(error.target) ?? []), error.message]);
    }
    return acc;
  }, new Map<File, string[]>()));
  /** Errors no listed file can carry — the per-upload file count, or a transport failure. */
  protected readonly generalErrors = computed(() => this.allErrors().filter(error => !error.target));
  protected readonly hasErrors = computed(() => this.allErrors().length > 0);
  protected readonly rejected = computed(() => this.rejection().length > 0);

  protected readonly pasting = computed(() => !!this.config.paste && this.tab() === 'paste');
  /** Whether there is anything to send — a picked file, or pasted text. */
  protected readonly ready = computed(() =>
    this.pasting() ? !!this.pasted().trim() : this.files().length > 0);

  /** What an upload sends from the pane showing: the picked files, or the pasted text. */
  private readonly toSend = computed(() =>
    this.pasting() ? (this.pasted().trim() ? [this.pastedAsFile()] : []) : this.files());

  /**
   * {@link SkillUploadDialogConfig.hint} and
   * {@link SkillUploadDialogConfig.hintPoints} as ONE multiline string, for the
   * drop zone's info tooltip.
   *
   * The wording is carried through verbatim — this only joins it. The blank
   * line after the lead-in and the bullets survive because the tooltip is
   * rendered with the `break-line` class, which is `white-space: pre-line`;
   * without it Material would collapse the whole thing onto one line.
   */
  protected readonly uploadInfo = computed(() => {
    const points = (this.config.hintPoints ?? []).map(point => `• ${point}`).join('\n');
    return [this.config.hint, points].filter(Boolean).join('\n\n');
  });

  /**
   * The ids this dialog's drop zone answers to. Unchanged from before the zone
   * was extracted into a shared component — an external test system selects on
   * them, so they belong to this surface rather than to the component.
   */
  protected readonly dataIds: FileDropZoneDataIds = {
    zone: 'skillUploadDropZone',
    fileInput: 'skillUploadFileInput',
    label: 'skillUploadDropLabel',
    browseFile: 'skillUploadSelectButton',
    list: 'skillUploadFileList',
    count: 'skillUploadPickedCount',
    name: 'skillUploadFileName',
    size: 'skillUploadFileSize',
    remove: 'skillUploadRemoveFileButton',
    clear: 'skillUploadClearButton',
    info: 'skillUploadInfoIcon',
    error: 'skillUploadFileError'
  };

  protected selectTab(tab: 'upload' | 'paste') {
    this.tab.set(tab);
    // A rejection belongs to the attempt that produced it, and that attempt was on
    // the other pane.
    this.rejection.set([]);
  }

  protected pasteChanged(text: string) {
    this.pasted.set(text);
    // Like picking new files: the last rejection was about text that is gone.
    this.rejection.set([]);
  }

  /**
   * The pasted document as the file the upload endpoint takes. Posting it through
   * the same path as a picked file is what keeps the two from diverging: the server
   * parses one bare SKILL.md either way.
   */
  private pastedAsFile(): File {
    return new File([this.pasted()], this.config.paste.fileName, {type: 'text/markdown'});
  }

  protected filesPicked(files: File[]) {
    this.files.set(files);
    // A new selection: the last rejection was about files that are gone. Their
    // size/count pre-flight is derived from the selection (preflightErrors).
    this.rejection.set([]);
  }

  protected removeFile(index: number) {
    const removed = this.files()[index];
    this.files.update(files => files.filter((_, i) => i !== index));
    this.rejection.update(errors => errors.filter(error => error.target !== removed));
  }

  /** "Change selection" sits below the zone, so it reaches in for the picker. */
  protected browse() {
    this.dropZone()?.browseFiles();
  }

  protected upload() {
    if (!this.ready() || this.uploading() || this.preflightErrors().length) {
      return;
    }
    const files = this.toSend();
    this.uploading.set(true);
    this.rejection.set([]);
    this.config.upload(files).subscribe({
      next: installed => {
        this.uploading.set(false);
        this.installed.set(installed ?? []);
      },
      error: err => {
        this.uploading.set(false);
        // The upload is atomic: any invalid file rejects the whole request and nothing
        // is written, so the picked files - or the pasted text - stay put for the user
        // to correct and retry.
        this.rejection.set(this.attachTo(parseSkillUploadErrors(err), files));
      }
    });
  }

  protected close() {
    this.dialogRef.close(this.installed() ?? undefined);
  }

  /** {@link attach} on the file pane; on the paste pane nothing to pin an error to. */
  private attachTo(errors: SkillUploadError[], files: File[]): AttachedUploadError[] {
    return this.pasting()
      ? errors.map((error): AttachedUploadError => ({...error, target: null}))
      : this.attach(errors, files);
  }

  /**
   * Resolve each error's file label (as the server reports it) to the file it is about.
   * A bundle member is reported as `<bundle label>:<member>` (PMC only); it lands on the
   * bundle's row with the member named in the message. A label that matches no listed
   * file stays untargeted and renders in the general area, labelled, so nothing the
   * server says is dropped.
   */
  private attach(errors: SkillUploadError[], files: File[]): AttachedUploadError[] {
    const labels = skillUploadLabels(files);
    return errors.map(error => {
      if (!error.file) {
        return {...error, target: null};
      }
      const exact = labels.indexOf(error.file);
      if (exact >= 0) {
        return {...error, target: files[exact]};
      }
      const bundle = labels.findIndex(label => error.file.startsWith(`${label}:`));
      return bundle >= 0
        ? {...error, message: `${error.file.slice(labels[bundle].length + 1)}: ${error.message}`, target: files[bundle]}
        : {...error, target: null};
    });
  }
}
