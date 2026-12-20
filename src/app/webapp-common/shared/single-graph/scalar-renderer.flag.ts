/**
 * TEMPORARY internal flag for the Plotly → Chart.js scalars migration: `true` renders scalar
 * frames with `sm-scalar-graph`, `false` keeps them on Plotly's `sm-single-graph`. Plots always
 * stay on Plotly. Not a user-, tenant- or deployment-facing option — never read it from server
 * config. It and the Plotly scalar branch are deleted once scalars are fully migrated.
 */
export const USE_CHARTJS_FOR_SCALARS = true;

/** Frame `layout.type` values that represent scalar charts (as opposed to arbitrary SDK plots). */
export const SCALAR_FRAME_TYPES = ['scalar', 'multiScalar', 'singleValues'] as const;

export const isScalarFrameType = (layoutType: string | undefined): boolean =>
  !!layoutType && (SCALAR_FRAME_TYPES as readonly string[]).includes(layoutType);
