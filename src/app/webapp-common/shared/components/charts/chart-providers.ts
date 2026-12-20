import {provideCharts, withDefaultRegisterables} from 'ng2-charts';

/**
 * Registers the chart.js controllers/scales/plugins for a component rendering `baseChart`.
 * Provided per chart component (not at the app root) so chart.js stays out of the initial bundle.
 * `Chart.register` is idempotent, so having several chart components provide it is harmless.
 */
export const chartProviders = provideCharts(withDefaultRegisterables());
