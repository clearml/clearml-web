import {vi} from 'vitest';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideMockStore} from '@ngrx/store/testing';
import {Directive, forwardRef, Input} from '@angular/core';
import {BaseChartDirective} from 'ng2-charts';
import {ScalarGraphComponent} from './scalar-graph.component';
import {ColorHashService} from '@common/shared/services/color-hash/color-hash.service';
import {ChartPreferences, ExtFrame} from '@common/shared/single-graph/graph-base';
import {ScalarKeyEnum} from '~/business-logic/model/events/scalarKeyEnum';
import {GraphViewerData} from '@common/shared/single-graph/graph-viewer/graph-viewer.consts';
import {smoothTypeEnum} from '@common/shared/single-graph/single-graph.utils';
import {initialState as colorPreferenceInitialState} from '@common/shared/ui-components/directives/choose-color/choose-color.reducer';

// Mirrors ng2-charts' BaseChartDirective selector so the template renders without the real chart.
// It aliases the real token too, so the component's `viewChild(BaseChartDirective)` resolves to this
// stub and the code paths that reach for the Chart instance can be exercised.
@Directive({
  // eslint-disable-next-line @angular-eslint/directive-selector
  selector: 'canvas[baseChart]',
  standalone: true,
  providers: [{provide: BaseChartDirective, useExisting: forwardRef(() => MockBaseChartDirective)}]
})
class MockBaseChartDirective {
  @Input() type: unknown;
  @Input() data: unknown;
  @Input() options: unknown;
  @Input() plugins: unknown;
  chart = {
    options: {} as {devicePixelRatio?: number},
    update: (): void => undefined,
    resize: (): void => undefined,
    draw: (): void => undefined,
    toBase64Image: (): string => 'data:image/png;base64,x'
  };
  update(): void { /* noop */ }
}

const scalarFrame = (): ExtFrame => ({
  metric: 'loss',
  variant: 'train',
  task: 'task-1',
  type: 'scalar',
  iter: 0,
  timestamp: 0,
  worker: '',
  variants: ['train', 'val'],
  config: {},
  layout: {type: 'scalar', title: {text: 'loss'}, xaxis: {title: {text: 'Iterations'}}, yaxis: {}} as ExtFrame['layout'],
  data: [
    {name: 'train', task: 'task-1', x: [0, 1, 2, 3], y: [1, 0.8, 0.6, 0.4], type: 'scatter'},
    {name: 'val', task: 'task-1', x: [0, 1, 2, 3], y: [1.1, 0.9, 0.7, 0.5], type: 'scatter'}
  ] as ExtFrame['data']
} as unknown as ExtFrame);

describe('ScalarGraphComponent', () => {
  let component: ScalarGraphComponent;
  let fixture: ComponentFixture<ScalarGraphComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ScalarGraphComponent],
      providers: [
        provideMockStore({initialState: {colorsPreference: colorPreferenceInitialState}}),
        ColorHashService
      ]
    })
      .overrideComponent(ScalarGraphComponent, {
        remove: {imports: [BaseChartDirective]},
        add: {imports: [MockBaseChartDirective]}
      })
      .compileComponents();

    fixture = TestBed.createComponent(ScalarGraphComponent);
    component = fixture.componentInstance;
  });

  const setInputs = (inputs: Record<string, unknown>) => {
    Object.entries(inputs).forEach(([k, v]) => fixture.componentRef.setInput(k, v));
    fixture.detectChanges();
  };

  it('should create', () => {
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('maps each scalar trace to one dataset when not smoothing', () => {
    setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Iter, smoothWeight: 0});
    const datasets = component['chartData']().datasets;
    expect(datasets.length).toBe(2);
    expect(datasets[0].label).toBe('train');
    expect(datasets[0].data).toEqual([
      {x: 0, y: 1}, {x: 1, y: 0.8}, {x: 2, y: 0.6}, {x: 3, y: 0.4}
    ]);
  });

  it('adds a smoothed overlay dataset per series when smoothing is on', () => {
    setInputs({
      chart: scalarFrame(),
      xAxisType: ScalarKeyEnum.Iter,
      smoothType: smoothTypeEnum.exponential,
      smoothWeight: 0.6
    });
    const datasets = component['chartData']().datasets;
    expect(datasets.length).toBe(4);
    expect(datasets.some(d => d.label === 'train (Smoothed)')).toBe(true);
    const legend = component['legendItems']();
    expect(legend.length).toBe(2);
    expect(legend[0].label).toBe('train (Smoothed)');
  });

  it('converts timestamp x-axis values to relative time from start', () => {
    const frame = scalarFrame();
    const base = 1_700_000_000_000;
    frame.data[0].x = [base, base + 1000, base + 2000];
    frame.data[0].y = [1, 2, 3];
    frame.data = [frame.data[0]];
    setInputs({chart: frame, xAxisType: ScalarKeyEnum.Timestamp, smoothWeight: 0});
    const points = component['chartData']().datasets[0].data as {x: number; y: number}[];
    expect(points[0].x).toBe(0);
    expect(points[1].x).toBeGreaterThan(0);
  });

  it('toggling a legend item emits the hidden original trace indices', () => {
    setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Iter, smoothWeight: 0});
    const emitted: number[][] = [];
    component.hiddenTracesChanged.subscribe(v => emitted.push(v));
    const secondSeries = component['legendItems']()[1];
    component['toggleSeries'](secondSeries);
    expect(emitted.at(-1)).toEqual([secondSeries.originalIndex]);
  });

  it('keeps parent-hidden traces in the emitted list', () => {
    const frame = scalarFrame();
    frame.data[0] = {...frame.data[0], visible: 'legendonly'} as ExtFrame['data'][number];
    setInputs({chart: frame, xAxisType: ScalarKeyEnum.Iter, smoothWeight: 0});
    const emitted: number[][] = [];
    component.hiddenTracesChanged.subscribe(v => emitted.push(v));
    component['toggleSeries'](component['legendItems']()[1]);
    expect(emitted.at(-1)).toEqual([0, 1]);
    component['toggleSeries'](component['legendItems']()[0]);
    expect(emitted.at(-1)).toEqual([1]);
  });

  it('drops the locally hidden traces when the chart identifier changes', () => {
    setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Iter, smoothWeight: 0, identifier: 'loss-a'});
    component['toggleSeries'](component['legendItems']()[1]);
    fixture.detectChanges();
    expect(component['legendItems']()[1].hidden).toBe(true);
    setInputs({identifier: 'loss-b'});
    expect(component['legendItems']()[1].hidden).toBe(false);
  });

  it('toggles log scale and emits the preference', () => {
    setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Iter});
    const emitted: ChartPreferences[] = [];
    component.chartPreferencesChanged.subscribe(v => emitted.push(v));
    component['toggleLog']();
    expect(emitted.at(-1)).toEqual({log: true});
    expect(component['chartOptions']().scales.y.type).toBe('logarithmic');
  });

  describe('log x axis', () => {
    it('toggles the x axis to log scale and emits the preference', () => {
      setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Iter});
      const emitted: ChartPreferences[] = [];
      component.chartPreferencesChanged.subscribe(v => emitted.push(v));
      expect(component['chartOptions']().scales.x.type).toBe('linear');
      component['toggleLogX']();
      expect(emitted.at(-1)).toEqual({logX: true});
      expect(component['chartOptions']().scales.x.type).toBe('logarithmic');
      // The y axis is independent.
      expect(component['chartOptions']().scales.y.type).toBe('linear');
      component['toggleLogX']();
      expect(emitted.at(-1)).toEqual({logX: false});
      expect(component['chartOptions']().scales.x.type).toBe('linear');
    });

    it('pins the lower bound to the smallest positive x, so a 0 sample does not hide the first decade', () => {
      setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Iter, chartSettings: {logX: true}});
      expect((component['chartOptions']().scales.x as { min: number }).min).toBe(1);
    });

    it('is not offered on a wall-time axis, and leaves it a time axis', () => {
      setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.IsoTime, chartSettings: {logX: true}});
      expect(component['toolbarActions']().map(a => a.id)).not.toContain('logXScaleButton');
      expect(component['chartOptions']().scales.x.type).toBe('time');
    });

    it('is offered on a relative-time axis', () => {
      setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Timestamp});
      expect(component['toolbarActions']().map(a => a.id)).toContain('logXScaleButton');
    });

    it('keeps an empty chart linear over its placeholder window', () => {
      const frame = {...scalarFrame(), data: []} as ExtFrame;
      setInputs({chart: frame, xAxisType: ScalarKeyEnum.Iter, chartSettings: {logX: true}});
      expect(component['chartOptions']().scales.x.type).toBe('linear');
    });

    it('drops only the captured x window when toggled', () => {
      setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Iter});
      component['capturedZoom'] = {x: {min: 1, max: 2}, y: {min: 0.4, max: 0.9}};
      component['toggleLogX']();
      expect(component['capturedZoom']).toEqual({y: {min: 0.4, max: 0.9}});
    });

    it('labels both log toggles with their axis', () => {
      setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Iter});
      const actions = component['toolbarActions']();
      const x = actions.find(a => a.id === 'logXScaleButton');
      const y = actions.find(a => a.id === 'logScaleButton');
      expect([x.badge, y.badge]).toEqual(['X', 'Y']);
      expect(x.label).toBe('Switch X axis to Logarithmic scale');
      expect(y.label).toBe('Switch Y axis to Logarithmic scale');
    });
  });

  it('hides the toggled dataset and the legend entry reactively', () => {
    setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Iter, smoothWeight: 0});
    const second = component['legendItems']()[1];
    component['toggleSeries'](second);
    expect(component['legendItems']()[1].hidden).toBe(true);
    expect(component['chartData']().datasets[1].hidden).toBe(true);
    component['toggleSeries'](second);
    expect(component['legendItems']()[1].hidden).toBe(false);
    expect(component['chartData']().datasets[1].hidden).toBe(false);
  });

  it('converts wall-time Date x values to epoch numbers', () => {
    const frame = scalarFrame();
    const base = 1_700_000_000_000;
    frame.data = [{
      ...frame.data[0],
      x: [new Date(base), new Date(base + 1000)] as unknown as number[],
      y: [1, 2]
    }] as ExtFrame['data'];
    setInputs({chart: frame, xAxisType: ScalarKeyEnum.IsoTime, smoothWeight: 0});
    const points = component['chartData']().datasets[0].data as {x: number; y: number}[];
    expect(points).toEqual([{x: base, y: 1}, {x: base + 1000, y: 2}]);
    expect(component['chartOptions']().scales.x.type).toBe('time');
  });

  it('maps bar-chart category labels to label indices', () => {
    const frame = scalarFrame();
    frame.layout = {...frame.layout, type: 'singleValues', title: {text: 'Summary'}} as ExtFrame['layout'];
    frame.data = [
      {name: 'task a', task: 't-a', type: 'bar', x: ['acc', 'loss'], y: [0.9, 0.1]},
      {name: 'task b', task: 't-b', type: 'bar', x: ['loss', 'f1'], y: [0.2, 0.7]}
    ] as unknown as ExtFrame['data'];
    setInputs({chart: frame, smoothWeight: 0});
    const data = component['chartData']();
    expect(data.labels).toEqual(['acc', 'loss', 'f1']);
    expect(data.datasets[1].data).toEqual([{x: 1, y: 0.2}, {x: 2, y: 0.7}]);
    expect(component['chartOptions']().scales.x.type).toBe('category');
    // decimation only applies to linear/time scales
    expect(component['chartOptions']().plugins.decimation.enabled).toBe(false);
  });

  it('keeps single-value bars on a category axis under wall time, not at epoch 0', () => {
    const frame = scalarFrame();
    frame.layout = {...frame.layout, type: 'singleValues', title: {text: 'exam score'}} as ExtFrame['layout'];
    frame.data = [
      {name: 'task a', task: 't-a', type: 'bar', x: [''], y: [0.6]},
      {name: 'task b', task: 't-b', type: 'bar', x: [''], y: [0.9]}
    ] as unknown as ExtFrame['data'];
    setInputs({chart: frame, xAxisType: ScalarKeyEnum.IsoTime, smoothWeight: 0, runStart: 1_700_000_000_000});
    const x = component['chartOptions']().scales.x as { type: string; min?: number; max?: number };
    expect(x.type).toBe('category');
    expect(x.min).toBeUndefined();
    expect(x.max).toBeUndefined();
  });

  it('dims compared traces carrying a reduced opacity', () => {
    const frame = scalarFrame();
    frame.data[1] = {...frame.data[1], opacity: 0.3} as ExtFrame['data'][number];
    setInputs({chart: frame, xAxisType: ScalarKeyEnum.Iter, isCompare: true, smoothWeight: 0});
    const datasets = component['chartData']().datasets;
    expect(datasets[0].borderColor).toMatch(/^rgb\(/);
    expect(datasets[1].borderColor).toMatch(/^rgba\(.*0\.3\)$/);
  });

  it('cycles the hover mode closest → x → x unified and emits each step', () => {
    setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Iter, defaultHoverMode: 'closest'});
    const emitted: ChartPreferences[] = [];
    component.chartPreferencesChanged.subscribe(v => emitted.push(v));
    component['cycleHoverMode']();
    expect(emitted.at(-1)).toEqual({hoverMode: 'x'});
    component['cycleHoverMode']();
    expect(emitted.at(-1)).toEqual({hoverMode: 'x unified'});
    // "x unified" is drawn by a DOM overlay, so the canvas tooltip is switched off
    expect(component['chartOptions']().plugins.tooltip.enabled).toBe(false);
    component['cycleHoverMode']();
    expect(emitted.at(-1)).toEqual({hoverMode: 'closest'});
  });

  it('toggles the spike lines preference', () => {
    setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Iter});
    const emitted: ChartPreferences[] = [];
    component.chartPreferencesChanged.subscribe(v => emitted.push(v));
    expect(component['showSpike']()).toBe(false);
    component['toggleSpike']();
    expect(emitted.at(-1)).toEqual({showSpike: true});
    expect(component['showSpike']()).toBe(true);
  });

  it('shows every toolbar action when no width constraint is given', () => {
    setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Iter, exportForReport: true});
    expect(component['overflowActions']()).toEqual([]);
    expect(component['visibleActions']().map(a => a.id)).toContain('embedButton');
  });

  it('orders the toolbar like the Plotly modebar, with maximize last', () => {
    setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Iter, exportForReport: true});
    expect(component['toolbarActions']().map(a => a.id)).toEqual([
      'downloadPngButton',
      'zoomButton',
      'panModeButton',
      'resetZoomButton',
      'spikeButton',
      'hoverModeButton',
      'logXScaleButton',
      'logScaleButton',
      'toggleLegendButton',
      'downloadJsonButton',
      'embedButton',
      'maximizeButton'
    ]);
  });

  it('starts armed for drag-to-zoom, with the wheel behind Ctrl', () => {
    setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Iter});
    const zoom = () => component['chartOptions']().plugins.zoom;
    expect(component['dragTool']()).toBe('zoom');
    expect(zoom().zoom.drag.enabled).toBe(true);
    expect(zoom().pan.enabled).toBe(false);
    // A plain wheel has to keep scrolling the page the charts sit on.
    expect(zoom().zoom.wheel.enabled).toBe(true);
    expect(zoom().zoom.wheel.modifierKey).toBe('ctrl');
    expect(component['toolbarActions']().find(a => a.id === 'zoomButton').active).toBe(true);

    // Arming pan takes the drag over; Ctrl stays required either way.
    component['dragTool'].set('pan');
    expect(zoom().zoom.drag.enabled).toBe(false);
    expect(zoom().pan.enabled).toBe(true);
    expect(zoom().zoom.wheel.modifierKey).toBe('ctrl');

    // Disarming leaves the wheel as the only way to zoom.
    component['dragTool'].set(null);
    expect(zoom().zoom.drag.enabled).toBe(false);
    expect(zoom().pan.enabled).toBe(false);
    expect(zoom().zoom.wheel.enabled).toBe(true);
  });

  it('moves the least important actions into the overflow menu on narrow charts', () => {
    setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Iter, exportForReport: true, width: 220});
    const visible = component['visibleActions']();
    const overflow = component['overflowActions']();
    expect(overflow.length).toBeGreaterThan(0);
    expect(visible.length + overflow.length).toBe(component['toolbarActions']().length);
    // Maximize and log scale are the last to be given up, and maximize stays rightmost.
    expect(visible.map(a => a.id)).toContain('logScaleButton');
    expect(visible.at(-1).id).toBe('maximizeButton');
    // Downloads go first.
    expect(overflow.map(a => a.id)).toContain('downloadPngButton');
    // The overflow trigger occupies a slot, so it must never hide just one action.
    expect(overflow.length).not.toBe(1);
  });

  it('keeps the visible buttons in display order regardless of how many overflow', () => {
    setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Iter, exportForReport: true, width: 260});
    const displayOrder = component['toolbarActions']().map(a => a.id);
    const visibleOrder = component['visibleActions']().map(a => a.id);
    expect(visibleOrder).toEqual(displayOrder.filter(id => visibleOrder.includes(id)));
  });

  it('keeps the toolbar clear of the page overlay covering the top-left corner', () => {
    // 417px is the two-in-a-row width where the floating "Toggle Graphs" button overlaps the header.
    setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Iter, exportForReport: true, width: 417});
    // 417 - 24 padding - 64 reserved = 329 → 10 slots of 30px, one spent on the overflow trigger.
    expect(component['visibleActions']().length).toBeLessThanOrEqual(10);
  });

  it('keeps the zoomed viewport when a toolbar toggle rebuilds the options', async () => {
    setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Iter});
    const bounds = {x: {min: 1, max: 2}, y: {min: 0.4, max: 0.9}};
    const applied: [string, { min: number; max: number }][] = [];
    const chart = component['chartRef']().chart as unknown as Record<string, unknown>;
    Object.assign(chart, {
      isZoomedOrPanned: () => true,
      getZoomedScaleBounds: () => bounds,
      zoomScale: (id: string, range: { min: number; max: number }) => applied.push([id, range])
    });
    // As the zoom plugin's onZoomComplete does at the end of a wheel/drag gesture.
    component['captureZoom']();
    // ...and by the time the options microtask runs, ng2-charts' ngOnChanges has already merged the
    // fresh scales in, so the live chart no longer reports a zoom. The viewport must come from what
    // the gesture captured, not from re-reading the chart here.
    chart.isZoomedOrPanned = () => false;

    // The options are swapped in a microtask; let the ones queued by setInputs settle first.
    await new Promise(resolve => setTimeout(resolve));
    applied.length = 0;

    // Arming the pan tool rebuilds the chart options, which is what used to drop the zoom.
    component['dragTool'].set('pan');
    fixture.detectChanges();
    await new Promise(resolve => setTimeout(resolve));

    expect(applied).toEqual([['x', bounds.x], ['y', bounds.y]]);
  });

  it('caps y tick labels at two decimals', () => {
    setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Iter});
    const format = (value: number) =>
      component['chartOptions']().scales.y.ticks.callback.call(null, value, 0, []);
    expect(format(2.4821002386634934)).toBe('2.48');
    expect(format(-6.517899761336507)).toBe('-6.52');
    expect(format(5)).toBe('5');
    expect(format(5.1)).toBe('5.1');
    // Tiny scalar ranges keep two significant digits, or every tick would read "0".
    expect(format(0.00012345)).toBe('0.00012');
  });

  it('keeps the exponential tick format a frame asks for', () => {
    const frame = scalarFrame();
    frame.layout = {...frame.layout, yaxis: {tickformat: '.1e'}} as ExtFrame['layout'];
    setInputs({chart: frame, xAxisType: ScalarKeyEnum.Iter});
    expect(component['chartOptions']().scales.y.ticks.callback.call(null, 0.00012345, 0, []))
      .toBe('1.2e-4');
  });

  it('reports one sample in "closest" and the whole x slice in the index modes', () => {
    const picking = () => {
      const options = component['chartOptions']();
      return {interaction: options.interaction, tooltip: options.plugins.tooltip};
    };

    // 'nearest' on the x metric alone ties every series at the hovered x and Chart.js returns all of
    // the tied items, so "closest" has to measure in both axes to report a single sample.
    setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Iter, smoothWeight: 0, defaultHoverMode: 'closest'});
    expect(picking().interaction).toEqual({intersect: false, mode: 'nearest', axis: 'xy'});
    expect(picking().tooltip.mode).toBe('nearest');
    expect(picking().tooltip.axis).toBe('xy');

    // Not Chart.js' own 'index' mode: that one matches by array index, which pairs up series logged
    // at different iterations wrongly (see registerXValueInteractionMode).
    for (const defaultHoverMode of ['x', 'x unified'] as const) {
      setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Iter, smoothWeight: 0, defaultHoverMode});
      expect(picking().interaction).toEqual({intersect: false, mode: 'xValue', axis: 'x'});
      expect(picking().tooltip.mode).toBe('xValue');
      expect(picking().tooltip.axis).toBe('x');
    }
  });

  it('anchors only the unified tooltip to the pointer, and keeps its items in series order', () => {
    const tooltip = () => component['chartOptions']().plugins.tooltip;

    // The single-sample modes keep Chart.js' `average` positioner, i.e. the reported sample(s).
    for (const defaultHoverMode of ['closest', 'x'] as const) {
      setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Iter, smoothWeight: 0, defaultHoverMode});
      expect(tooltip().position).toBe('average');
    }

    // "x unified" lists every series, so its box has no single sample to sit on: it follows the
    // pointer. This is also the mode a graph starts in.
    setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Iter, smoothWeight: 0, defaultHoverMode: undefined});
    expect(component['hoverMode']()).toBe('x unified');
    expect(tooltip().position).toBe('cursor');

    // Lower value, later series: it must still sort after the first one.
    const item = (datasetIndex: number, y: number) => ({datasetIndex, raw: {x: 0, y}} as never);
    expect(tooltip().itemSort(item(0, 0.1), item(1, 9), null)).toBeLessThan(0);
    expect(tooltip().itemSort(item(1, 9), item(0, 0.1), null)).toBeGreaterThan(0);
  });

  describe('empty frame', () => {
    const emptyFrame = (): ExtFrame => {
      const frame = scalarFrame();
      frame.data = [] as ExtFrame['data'];
      return frame;
    };
    const xRange = () => component['chartOptions']().scales.x as { min: number; max: number };

    it('still draws the chart, with a note instead of a blank box', () => {
      setInputs({chart: emptyFrame(), xAxisType: ScalarKeyEnum.Iter});
      expect(component['isEmpty']()).toBe(true);
      expect(fixture.nativeElement.querySelector('canvas')).toBeTruthy();
      expect(fixture.nativeElement.querySelector('[data-id="noChartData"]').textContent.trim())
        .toContain('NO CHART DATA');
    });

    it('cannot be zoomed or panned', () => {
      setInputs({chart: emptyFrame(), xAxisType: ScalarKeyEnum.Iter});
      const zoom = component['chartOptions']().plugins.zoom;
      expect(zoom.zoom.wheel.enabled).toBe(false);
      expect(zoom.zoom.pinch.enabled).toBe(false);
      expect(zoom.pan.enabled).toBe(false);
    });

    it('offers no chart actions', () => {
      setInputs({chart: emptyFrame(), xAxisType: ScalarKeyEnum.Iter, exportForReport: true, width: 220});
      expect(component['visibleActions']()).toEqual([]);
      expect(component['overflowActions']()).toEqual([]);
      expect(fixture.nativeElement.querySelectorAll('.graph-toolbar button').length).toBe(0);
    });

    it('treats a frame whose traces carry no samples as empty', () => {
      const frame = emptyFrame();
      frame.data = [{name: 'train', task: 'task-1', x: [], y: [], type: 'scatter'}] as ExtFrame['data'];
      setInputs({chart: frame, xAxisType: ScalarKeyEnum.Iter});
      expect(component['isEmpty']()).toBe(true);
    });

    it('scales y from 1 to 10', () => {
      setInputs({chart: emptyFrame(), xAxisType: ScalarKeyEnum.Iter});
      const y = component['chartOptions']().scales.y as { min: number; max: number };
      expect([y.min, y.max]).toEqual([1, 10]);
    });

    it('spans the last hour on a wall-time axis', () => {
      const before = Date.now();
      setInputs({chart: emptyFrame(), xAxisType: ScalarKeyEnum.IsoTime});
      const {min, max} = xRange();
      expect(max - min).toBe(60 * 60 * 1000);
      expect(max).toBeGreaterThanOrEqual(before);
    });

    it('spans an hour from zero on a relative-time axis', () => {
      setInputs({chart: emptyFrame(), xAxisType: ScalarKeyEnum.Timestamp});
      // The axis is titled in seconds while there are no samples to pick a coarser unit from.
      expect([xRange().min, xRange().max]).toEqual([0, 3600]);
    });

    it('spans at least an hour from the run start when one is given', () => {
      const started = Date.parse('2026-08-12T09:00:00.000Z');
      const ended = started + 10 * 60 * 1000;
      setInputs({chart: emptyFrame(), xAxisType: ScalarKeyEnum.IsoTime, runStart: started, runEnd: ended});
      expect([xRange().min, xRange().max]).toEqual([started, started + 60 * 60 * 1000]);
    });

    it('spans the whole run when it ran longer than an hour', () => {
      const started = Date.parse('2026-08-12T09:00:00.000Z');
      const ended = started + 5 * 60 * 60 * 1000;
      setInputs({chart: emptyFrame(), xAxisType: ScalarKeyEnum.IsoTime, runStart: started, runEnd: ended});
      expect([xRange().min, xRange().max]).toEqual([started, ended]);
    });

    it('extends a live run to now', () => {
      const started = Date.now() - 3 * 60 * 60 * 1000;
      const before = Date.now();
      setInputs({chart: emptyFrame(), xAxisType: ScalarKeyEnum.IsoTime, runStart: started});
      expect(xRange().min).toBe(started);
      expect(xRange().max).toBeGreaterThanOrEqual(before);
    });

    it('drops the note and the y tick labels in a bare empty state', () => {
      setInputs({chart: emptyFrame(), xAxisType: ScalarKeyEnum.Iter, bareEmptyState: true});
      expect(fixture.nativeElement.querySelector('[data-id="noChartData"]')).toBeNull();
      expect(component['chartOptions']().scales.y.ticks.display).toBe(false);
      // The x labels stay: they say what the placeholder window covers.
      expect(component['chartOptions']().scales.x.ticks.display).not.toBe(false);
    });

    it('keeps the y tick labels once samples arrive, bare or not', () => {
      setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Iter, bareEmptyState: true});
      expect(component['chartOptions']().scales.y.ticks.display).toBe(true);
    });

    it('leaves the axes auto-ranged once samples arrive', () => {
      setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Iter});
      expect(component['isEmpty']()).toBe(false);
      expect(fixture.nativeElement.querySelector('[data-id="noChartData"]')).toBeNull();
      expect(xRange().min).toBeUndefined();
      expect((component['chartOptions']().scales.y as { min: number }).min).toBeUndefined();
    });
  });

  describe('run window on a wall-time axis', () => {
    const minute = 60 * 1000;
    const started = Date.parse('2026-08-12T09:00:00.000Z');
    const ended = started + 120 * minute;
    // Two samples, a few minutes into a two-hour run.
    const wallTimeFrame = (xs = [started + 30 * minute, started + 35 * minute]): ExtFrame => {
      const frame = scalarFrame();
      frame.data = [{name: 'requests', task: 'task-1', x: xs.map(x => new Date(x)), y: [3, 5], type: 'scatter'}] as ExtFrame['data'];
      return frame;
    };
    const xRange = () => component['chartOptions']().scales.x as { min: number; max: number };

    it('spans the whole run around a few samples', () => {
      setInputs({chart: wallTimeFrame(), xAxisType: ScalarKeyEnum.IsoTime, runStart: started, runEnd: ended});
      expect([xRange().min, xRange().max]).toEqual([started, ended]);
    });

    it('runs up to now while the run is live', () => {
      const before = Date.now();
      setInputs({chart: wallTimeFrame(), xAxisType: ScalarKeyEnum.IsoTime, runStart: started});
      expect(xRange().min).toBe(started);
      expect(xRange().max).toBeGreaterThanOrEqual(before);
    });

    it('widens to keep samples reported outside the run in view', () => {
      const early = started - 5 * minute;
      const late = ended + 5 * minute;
      setInputs({chart: wallTimeFrame([early, late]), xAxisType: ScalarKeyEnum.IsoTime, runStart: started, runEnd: ended});
      expect([xRange().min, xRange().max]).toEqual([early, late]);
    });

    it('stays auto-ranged without a run start, or off the wall-time axis', () => {
      setInputs({chart: wallTimeFrame(), xAxisType: ScalarKeyEnum.IsoTime});
      expect(xRange().min).toBeUndefined();
      setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Iter, runStart: started, runEnd: ended});
      expect(xRange().min).toBeUndefined();
    });

    it('hands the run window to the maximized viewer', () => {
      setInputs({chart: wallTimeFrame(), xAxisType: ScalarKeyEnum.IsoTime, runStart: started, runEnd: ended});
      let opened: GraphViewerData;
      component.maximizeClicked.subscribe(data => opened = data);
      component['maximize']();
      expect([opened.runStart, opened.runEnd]).toEqual([started, ended]);
    });

    it('keeps zoom and the chart actions, unlike the empty state', () => {
      setInputs({chart: wallTimeFrame(), xAxisType: ScalarKeyEnum.IsoTime, runStart: started, runEnd: ended});
      expect(component['chartOptions']().plugins.zoom.zoom.wheel.enabled).toBe(true);
      expect(component['visibleActions']().length).toBeGreaterThan(0);
    });
  });

  it('collapses the legend without losing the entries', () => {
    setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Iter});
    expect(component['showLegend']()).toBe(true);
    component['toggleLegend']();
    expect(component['showLegend']()).toBe(false);
    expect(component['legendAvailable']()).toBe(true);
  });

  describe('double-click on the plot resets zoom/pan', () => {
    it('clears the captured viewport and asks the chart to reset', () => {
      setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Iter});
      const chart = component['chartRef']().chart as unknown as { resetZoom?: () => void };
      const resetZoom = vi.fn();
      chart.resetZoom = resetZoom;
      component['capturedZoom'] = {x: {min: 1, max: 2}};

      component['resetZoom']();

      expect(resetZoom).toHaveBeenCalledOnce();
      expect(component['capturedZoom']).toBeNull();
    });

    it('is wired to a double-click on the canvas', () => {
      setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Iter});
      const spy = vi.spyOn(component as unknown as { resetZoom: () => void }, 'resetZoom');

      fixture.nativeElement.querySelector('canvas').dispatchEvent(new MouseEvent('dblclick', {bubbles: true}));

      expect(spy).toHaveBeenCalledOnce();
    });
  });

  describe('double-click on a legend label isolates/restores series', () => {
    it('hides every other series and keeps the double-clicked one visible', () => {
      setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Iter, smoothWeight: 0});
      const emitted: number[][] = [];
      component.hiddenTracesChanged.subscribe(v => emitted.push(v));
      const [train, val] = component['legendItems']();

      component['isolateSeries'](train);

      expect(component['legendItems']()[0].hidden).toBe(false);
      expect(component['legendItems']()[1].hidden).toBe(true);
      expect(emitted.at(-1)).toEqual([val.originalIndex]);
    });

    it('reveals every series again when the only-visible one is double-clicked', () => {
      setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Iter, smoothWeight: 0});
      component['isolateSeries'](component['legendItems']()[0]);
      expect(component['legendItems']().map(i => i.hidden)).toEqual([false, true]);
      const emitted: number[][] = [];
      component.hiddenTracesChanged.subscribe(v => emitted.push(v));

      // Re-read the item fresh, as the template's next render would hand back to a real click.
      component['isolateSeries'](component['legendItems']()[0]);

      expect(component['legendItems']().every(i => !i.hidden)).toBe(true);
      expect(emitted.at(-1)).toEqual([]);
    });

    it('toggles between isolating and restoring across repeated double-clicks', () => {
      setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Iter, smoothWeight: 0});
      const isolate = () => component['isolateSeries'](component['legendItems']()[0]);

      isolate();
      expect(component['legendItems']().map(i => i.hidden)).toEqual([false, true]);
      isolate();
      expect(component['legendItems']().map(i => i.hidden)).toEqual([false, false]);
      isolate();
      expect(component['legendItems']().map(i => i.hidden)).toEqual([false, true]);
    });

    it('decides isolate vs. restore from live visibility, not a stale item snapshot', () => {
      // Regression test: a double-click's two `click` events land before its `dblclick`, and each
      // can flip the double-clicked item's own hidden flag — so the `item` object a template
      // binding handed to the handler can be one render behind by the time it runs. The isolate
      // decision must be based on current state (looked up by `originalIndex`), not on whatever
      // `.hidden` happens to be on the object passed in.
      setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Iter, smoothWeight: 0});
      const train = component['legendItems']()[0];
      component['isolateSeries'](train);
      expect(component['legendItems']().map(i => i.hidden)).toEqual([false, true]);

      const staleTrain = {...train, hidden: true}; // claims train is hidden; it isn't
      const emitted: number[][] = [];
      component.hiddenTracesChanged.subscribe(v => emitted.push(v));

      component['isolateSeries'](staleTrain);

      expect(component['legendItems']().every(i => !i.hidden)).toBe(true);
      expect(emitted.at(-1)).toEqual([]);
    });

    it('is wired to a double-click on the legend label', () => {
      setInputs({chart: scalarFrame(), xAxisType: ScalarKeyEnum.Iter, smoothWeight: 0});
      const labels = fixture.nativeElement.querySelectorAll('.graph-legend .legend-label');

      labels[0].dispatchEvent(new MouseEvent('dblclick', {bubbles: true}));
      fixture.detectChanges();

      expect(component['legendItems']()[0].hidden).toBe(false);
      expect(component['legendItems']()[1].hidden).toBe(true);
    });
  });
});
