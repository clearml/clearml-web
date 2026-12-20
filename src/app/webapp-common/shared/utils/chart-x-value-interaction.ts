import {Element, Interaction, InteractionItem, InteractionModeFunction, VisualElement} from 'chart.js';
import {getRelativePosition} from 'chart.js/helpers';

declare module 'chart.js' {
  interface InteractionModeMap {
    xValue: InteractionModeFunction;
  }
}

/** Name of the mode registered by {@link registerXValueInteractionMode}. */
export const X_VALUE_INTERACTION_MODE = 'xValue';

/**
 * Registers an `xValue` interaction mode: one item per visible dataset, each the sample closest to
 * the pointer *along x*.
 *
 * This is what Chart.js' `index` mode is usually taken to mean, but `index` matches by array index —
 * it finds the nearest sample and then reports the element at that same index in every other
 * dataset. Two scalar series logged at different iterations (a common case: different tasks in a
 * compare, or metrics reported at different intervals) don't line up index-for-index, so the box
 * would list one series at the hovered x next to another at a completely different x, and a shorter
 * series would drop out of the box entirely once the index ran past its end.
 *
 * Samples outside the visible area are skipped, so a zoomed-in window only reports what it shows.
 *
 * Idempotent — modes are keyed by name, so registering from several chart components only ever
 * assigns the same function.
 */
export const registerXValueInteractionMode = () => {
  Interaction.modes[X_VALUE_INTERACTION_MODE] = (chart, e, options, useFinalPosition) => {
    const position = getRelativePosition(e, chart);
    const items: InteractionItem[] = [];

    for (const meta of chart.getSortedVisibleDatasetMetas()) {
      let nearest: InteractionItem;
      let minDistance = Number.POSITIVE_INFINITY;

      // `meta.data` is typed as the bare Element, but every drawable element implements VisualElement
      // (that's what Chart.js' own interaction handlers call into).
      (meta.data as (Element & VisualElement)[]).forEach((element, index) => {
        const center = element.getCenterPoint(useFinalPosition);
        if (!options.includeInvisible && !chart.isPointInArea(center)) {
          return;
        }
        const distance = Math.abs(center.x - position.x);
        if (distance < minDistance) {
          minDistance = distance;
          nearest = {element, datasetIndex: meta.index, index};
        }
      });

      if (nearest) {
        items.push(nearest);
      }
    }
    return items;
  };
};
