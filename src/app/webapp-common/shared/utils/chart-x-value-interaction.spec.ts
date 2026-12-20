import {Chart, ChartEvent, Interaction, InteractionOptions, Point} from 'chart.js';
import {registerXValueInteractionMode, X_VALUE_INTERACTION_MODE} from './chart-x-value-interaction';

// A pointer event carrying chart-area coordinates: Chart.js' getRelativePosition() returns the event
// as-is once it has a `native` key, so no canvas geometry is needed here.
const at = (x: number) => ({type: 'mousemove', x, y: 0, native: null} as unknown as ChartEvent);

const element = (x: number) => ({getCenterPoint: () => ({x, y: 0} as Point)});

/** One meta per dataset, each holding elements at the given x pixels. */
const chartOf = (datasets: number[][], inArea: (point: Point) => boolean = () => true) => ({
  getSortedVisibleDatasetMetas: () => datasets.map((xs, index) => ({index, data: xs.map(element)})),
  isPointInArea: inArea
} as unknown as Chart);

const options = {intersect: false, mode: X_VALUE_INTERACTION_MODE, axis: 'x'} as InteractionOptions;

const pick = (chart: Chart, x: number) =>
  Interaction.modes[X_VALUE_INTERACTION_MODE](chart, at(x), options, false)
    .map(item => ({datasetIndex: item.datasetIndex, index: item.index}));

describe('xValue interaction mode', () => {
  beforeEach(() => registerXValueInteractionMode());

  it('reports the sample nearest the pointer x, per dataset', () => {
    // Second dataset is sampled at every other x, so index-for-index it does not line up with the
    // first one - the whole reason this mode exists.
    const chart = chartOf([[0, 25, 50, 75, 100], [0, 50, 100]]);

    expect(pick(chart, 0)).toEqual([{datasetIndex: 0, index: 0}, {datasetIndex: 1, index: 0}]);
    // x=74 is on the dense series' 4th sample; the sparse one has nothing there, so it contributes
    // its closest sample (x=50, 24px away — nearer than x=100).
    expect(pick(chart, 74)).toEqual([{datasetIndex: 0, index: 3}, {datasetIndex: 1, index: 1}]);
    expect(pick(chart, 80)).toEqual([{datasetIndex: 0, index: 3}, {datasetIndex: 1, index: 2}]);
    // Past the sparse series' second sample, where `index` mode would have run off its end.
    expect(pick(chart, 100)).toEqual([{datasetIndex: 0, index: 4}, {datasetIndex: 1, index: 2}]);
  });

  it('keeps one item per dataset and preserves dataset order', () => {
    const items = pick(chartOf([[0, 10], [0, 10], [0, 10]]), 4);
    expect(items).toEqual([
      {datasetIndex: 0, index: 0}, {datasetIndex: 1, index: 0}, {datasetIndex: 2, index: 0}
    ]);
  });

  it('ignores samples outside the chart area and datasets left with none', () => {
    // Emulates a zoomed-in window: only x in [40, 60] is on screen.
    const chart = chartOf([[0, 50, 100], [0, 100]], point => point.x >= 40 && point.x <= 60);
    expect(pick(chart, 50)).toEqual([{datasetIndex: 0, index: 1}]);
  });

  it('skips empty datasets', () => {
    expect(pick(chartOf([[], [10]]), 0)).toEqual([{datasetIndex: 1, index: 0}]);
  });
});
