import {Component, computed, input} from '@angular/core';
import * as Diff from 'diff';

// Rows longer than this are shown without highlighting - finding a few changed words in them isn't the point
const MAX_ROW_LENGTH = 3000;
// Words we're willing to diff before giving up on the highlight
const MAX_EDIT_LENGTH = 200;
// Below this ratio of unchanged characters the rows are different rather than edited, and highlighting
// almost every word of them only adds noise to the row already marked as changed
const MIN_SIMILARITY = 0.4;

export interface InlineDiffSegment {
  value: unknown;
  changed?: boolean;
}

/**
 * An object row (an object in one compared entity where another has a value) is shown as JSON. Interpolating
 * it would show [object Object], or throw for a null-prototype object, such as a parsed model design.
 */
function displayValue(value: unknown): unknown {
  if (typeof value !== 'object' || value === null) {
    return value;
  }
  try {
    return JSON.stringify(value);
  } catch {
    return '';
  }
}

/**
 * @description
 * Splits a row into the parts that were changed compared to the base task's row and the parts that weren't.
 * A single unchanged segment (the row as it is) means the row shouldn't be highlighted word by word.
 */
export function inlineDiffSegments(value: unknown, origin: unknown): InlineDiffSegment[] {
  const asIs = [{value: displayValue(value)}];
  if (typeof value !== 'string' || typeof origin !== 'string' || value === origin ||
    value.length > MAX_ROW_LENGTH || origin.length > MAX_ROW_LENGTH) {
    return asIs;
  }

  const parts = Diff.diffWordsWithSpace(origin, value, {maxEditLength: MAX_EDIT_LENGTH});
  if (!parts) {
    return asIs;
  }

  let unchanged = 0;
  const segments: InlineDiffSegment[] = [];
  parts.forEach(part => {
    // Removed words belong to the base task's row, which shows them on its own side
    if (part.removed) {
      return;
    }
    if (!part.added) {
      unchanged += part.value.length;
    }
    segments.push({value: part.value, changed: part.added});
  });

  return unchanged / Math.max(value.length, origin.length) < MIN_SIMILARITY ? asIs : segments;
}

@Component({
  selector: 'sm-inline-diff',
  // Kept on a single line - the row is rendered inside a <pre>, where whitespace shows
  template: `@for (segment of segments(); track $index) {<span [class.changed]="segment.changed">{{ segment.value }}</span>}`,
  styleUrl: './inline-diff.component.scss'
})
export class InlineDiffComponent {
  value = input<unknown>();
  /** The base task's value of the same row */
  origin = input<unknown>();

  protected segments = computed(() => inlineDiffSegments(this.value(), this.origin()));
}
