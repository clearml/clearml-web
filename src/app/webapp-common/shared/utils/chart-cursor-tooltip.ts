import {ChartType, Tooltip, TooltipPositionerFunction} from 'chart.js';

declare module 'chart.js' {
  interface TooltipPositionerMap {
    cursor: TooltipPositionerFunction<ChartType>;
  }
}

/** Gap between the pointer and a DOM tooltip anchored to it. */
export const CURSOR_TOOLTIP_OFFSET = 12;

/**
 * Registers a `cursor` tooltip positioner, which anchors the tooltip to the pointer instead of to
 * the hovered sample.
 *
 * Chart.js' default `average` positioner puts the caret on the active point(s), so with `index` /
 * `nearest` interaction the tooltip jumps up and down as the pointer travels along a jagged
 * series. Following the pointer keeps it steady while the crosshair still marks the sample.
 *
 * Idempotent — positioners are keyed by name, so calling this from several chart components only
 * ever assigns the same function.
 */
export const registerCursorTooltipPositioner = () => {
  Tooltip.positioners.cursor = (_items, eventPosition) =>
    eventPosition ? {x: eventPosition.x, y: eventPosition.y} : false;
};
