import {
  ChangeDetectorRef,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
  viewChild
} from '@angular/core';
import {explicitEffect} from 'ngxtension/explicit-effect';
import {BaseChartDirective} from 'ng2-charts';
import {chartProviders} from '@common/shared/components/charts/chart-providers';
import {
  Chart,
  ChartData,
  ChartDataset,
  ChartOptions,
  ChartType,
  Plugin,
  Scale,
  Tick,
  TooltipModel
} from 'chart.js';
import zoomPlugin from 'chartjs-plugin-zoom';
import 'chartjs-adapter-date-fns';
import {TinyColor} from '@ctrl/tinycolor';
import {cloneDeep} from 'lodash-es';
import {MatProgressSpinner} from '@angular/material/progress-spinner';
import {MatIcon} from '@angular/material/icon';
import {MatIconButton} from '@angular/material/button';
import {MatMenuModule} from '@angular/material/menu';
import {TooltipDirective} from '@common/shared/ui-components/indicators/tooltip/tooltip.directive';
import {ChooseColorDirective} from '@common/shared/ui-components/directives/choose-color/choose-color.directive';
import {TagListComponent} from '@common/shared/ui-components/tags/tag-list/tag-list.component';
import {ColorHashService} from '@common/shared/services/color-hash/color-hash.service';
import {ScalarKeyEnum} from '~/business-logic/model/events/scalarKeyEnum';
import {chooseTimeUnit} from '@common/shared/utils/choose-time-unit';
import {download} from '@common/shared/utils/download';
import {
  generateColorKey,
  getSmoothedLine,
  SmoothTypeEnum
} from '@common/shared/single-graph/single-graph.utils';
import {ChartHoverModeEnum} from '@common/experiments/shared/common-experiments.const';
import {GraphViewerData} from '@common/shared/single-graph/graph-viewer/graph-viewer.consts';
import {
  ChartPreferences,
  ExtData,
  ExtFrame,
  ExtLegend,
  GraphBaseComponent
} from '@common/shared/single-graph/graph-base';
import {
  CURSOR_TOOLTIP_OFFSET,
  registerCursorTooltipPositioner
} from '@common/shared/utils/chart-cursor-tooltip';
import {
  registerXValueInteractionMode,
  X_VALUE_INTERACTION_MODE
} from '@common/shared/utils/chart-x-value-interaction';

// The zoom plugin is registered once; Chart.register de-duplicates by plugin id so this is safe
// even though sm-scatter-plot also registers it.
Chart.register(zoomPlugin);
registerCursorTooltipPositioner();
registerXValueInteractionMode();

/** PNG export resolution multiplier — matches Plotly's `toImageButtonOptions.scale`. */
const PNG_EXPORT_SCALE = 3;

/** Width one toolbar button occupies — the state layer size plus the flex gap, both set in the SCSS. */
const TOOLBAR_SLOT_WIDTH = 30;

/**
 * Content width the toolbar must leave free on the left. Two reasons: the title needs a few
 * readable characters, and the scalars/plots pages float a "Toggle Graphs" button
 * (`.hover-button`, z-index 14) over the first chart's top-left corner — a toolbar reaching that
 * far would render underneath it and lose its clicks to the overlay.
 */
const TOOLBAR_RESERVED_WIDTH = 64;

/** Horizontal padding of `.scalar-graph`, excluded from the width available to the header. */
const GRAPH_HORIZONTAL_PADDING = 24;

/**
 * Placeholder axis window for a frame that carries no samples: the chart is still drawn so the
 * user sees axes and a grid rather than a blank box. One hour on the x axis, one decade (1–10) on
 * the y axis — the latter also reads correctly under log scale.
 */
const EMPTY_RANGE_HOUR_MS = 60 * 60 * 1000;
const EMPTY_RANGE_Y = {min: 1, max: 10};
/** Iterations are not time, so an empty iteration axis gets a plain 0–10 window instead. */
const EMPTY_RANGE_ITERATIONS = 10;

/**
 * Order in which actions are given up to the overflow menu as the chart narrows — least valuable
 * first. Independent of the display order, so the buttons keep their Plotly-matching positions
 * (maximize rightmost) no matter how many of them are showing.
 */
const DROP_ORDER = [
  'downloadPngButton',
  'downloadJsonButton',
  'embedButton',
  'spikeButton',
  'panModeButton',
  'zoomButton',
  'toggleLegendButton',
  'resetZoomButton',
  'hoverModeButton',
  'logXScaleButton',
  'logScaleButton',
  'maximizeButton'
];

interface ScalarDataPoint {
  x: number;
  y: number;
}

interface ScalarSeries {
  /** Index into the original (pre-smoothing) `chart.data` array — the contract for hiddenTracesChanged. */
  originalIndex: number;
  dataset: ChartDataset<'line' | 'bar', ScalarDataPoint[]>;
  colorKey: string;
  colorPickerKey: string;
  originalColor: string;
  label: string;
  fullName: string;
  isSmoothed: boolean;
  /** Raw line dimmed (or hidden) because a smoothed line is drawn over it. */
  faded: boolean;
  hidden: boolean;
}

interface LegendItem {
  label: string;
  fullName: string;
  color: string;
  hidden: boolean;
  colorPickerKey: string;
  originalIndex: number;
}

interface UnifiedTooltip {
  title: string;
  rows: { label: string; value: string; color: string }[];
  position: { x: number; y: number };
}

/**
 * One toolbar entry. Declared in display order; which ones move into the overflow menu when the
 * header is too narrow is decided separately by DROP_ORDER.
 */
interface ToolbarAction {
  id: string;
  icon: string;
  label: string;
  /** Short overlay drawn on the icon's corner — tells apart actions that share an icon (the X/Y log toggles). */
  badge?: string;
  active?: boolean;
  disabled?: boolean;
  run: (event: MouseEvent) => void;
}

/**
 * Chart.js renderer for scalar charts. Mirrors the public input/output contract of
 * `SingleGraphComponent` so the container can swap between the two renderers transparently.
 */
@Component({
  selector: 'sm-scalar-graph',
  templateUrl: './scalar-graph.component.html',
  styleUrls: ['./scalar-graph.component.scss'],
  imports: [
    BaseChartDirective,
    MatProgressSpinner,
    MatIcon,
    MatIconButton,
    MatMenuModule,
    TooltipDirective,
    ChooseColorDirective,
    TagListComponent
  ],
  providers: [chartProviders, {provide: GraphBaseComponent, useExisting: ScalarGraphComponent}]
})
export class ScalarGraphComponent extends GraphBaseComponent {
  private colorHash = inject(ColorHashService);
  public changeDetector = inject(ChangeDetectorRef);

  private chartRef = viewChild(BaseChartDirective);
  private unifiedTooltipRef = viewChild<ElementRef<HTMLDivElement>>('unifiedTooltipEl');

  chart = input<ExtFrame>();
  identifier = input<string>();
  id = input<string>();
  isMaximized = input(false);
  hideTitle = input(false);
  showLoaderOnDraw = input(true);
  hideMaximize = input<'show' | 'hide' | 'disabled'>('show');
  legendConfiguration = input<Partial<ExtLegend>>({});
  height = input<number>();
  width = input<number>();
  legendStringLength = input(19);
  graphsNumber = input<number>();
  xAxisType = input<ScalarKeyEnum>();
  defaultHoverMode = input<ChartHoverModeEnum>();
  lineWidth = input<number>();
  smoothType = input<SmoothTypeEnum>();
  smoothSigma = input<number>();
  smoothWeight = input<number>();
  exportForReport = input(false);
  hideDownloadButtons = input(false);
  noMargins = input(false);
  graphTitle = input<string>();
  disableNavigation = input(false);
  moveLegendToTitle = input(false);
  hideLegend = input(false);
  /**
   * Draws the empty state as bare placeholder axes: no "no chart data" note, and no y tick labels —
   * a value scale means nothing without samples. Application report panels use this for a metric
   * their instance hasn't reported yet; the scalars pages keep the note and the scale.
   */
  bareEmptyState = input(false);
  /**
   * The run's wall-clock window, in epoch ms. When `runStart` is given, a wall-time axis spans the
   * whole run instead of hugging the samples: a metric with a few points (or none yet) is drawn
   * against the time the run has actually been up, rather than stretched across the chart or over
   * the hour before now. `runEnd` is when the run stopped; leave it unset for a live run, which then
   * extends to "now". Ignored by the relative and iteration axes, which already start at the
   * beginning of the run.
   */
  runStart = input<number>();
  runEnd = input<number>();

  chartSettings = model<ChartPreferences>({});

  createEmbedCode = output<{ xaxis: ScalarKeyEnum; domRect: DOMRect }>();
  maximizeClicked = output<GraphViewerData>();
  chartPreferencesChanged = output<ChartPreferences>();
  hiddenTracesChanged = output<number[]>();

  public chartType: ChartType = 'line';
  public loading = false;

  // Series toggled off through the legend, tracked by original trace index (survives redraws).
  private hiddenIndices = signal(new Set<number>());

  // Armed drag gesture: box-zoom, pan, or neither (`null` leaves only Ctrl+wheel zoom). Box-zoom is
  // the default, as it was Plotly's: dragging a rectangle over the plot zooms into it without having
  // to arm anything first.
  protected readonly dragTool = signal<'zoom' | 'pan' | null>('zoom');
  protected readonly legendCollapsed = signal(false);
  // Keeps the hover-revealed toolbar visible while the pointer is inside the overflow menu overlay.
  protected readonly overflowMenuOpen = signal(false);
  protected readonly unifiedTooltip = signal<UnifiedTooltip>(null);

  protected readonly title = computed(() => this.computeTitle(this.chart()));
  protected readonly logScale = computed(() => this.chartSettings()?.log ?? false);
  /**
   * A log x axis only makes sense for a numeric x: wall time is a date axis and the single-value
   * bar chart a category one. The preference is kept either way, so it returns with the next
   * iteration / relative-time chart.
   */
  protected readonly logXSupported = computed(() =>
    this.xAxisType() !== ScalarKeyEnum.IsoTime && !this.isBar());
  protected readonly logXScale = computed(() => this.logXSupported() && (this.chartSettings()?.logX ?? false));
  protected readonly showSpike = computed(() => this.chartSettings()?.showSpike ?? false);
  protected readonly hoverMode = computed<ChartHoverModeEnum>(() =>
    this.chartSettings()?.hoverMode ?? this.defaultHoverMode() ?? 'x unified');
  protected readonly hoverModeLabel = computed(() => {
    const mode = this.hoverMode();
    return `Hover: ${typeof mode === 'string' ? mode.charAt(0).toUpperCase() + mode.slice(1) : 'None'}`;
  });
  protected readonly hoverModeIcon = computed(() => {
    switch (this.hoverMode()) {
      case 'x':
        return 'al-ico-hover-x';
      case 'x unified':
        return 'al-ico-hover-x-unified';
      default:
        return 'al-ico-hover-closest';
    }
  });

  private readonly series = computed<ScalarSeries[]>(() => this.buildSeries());

  /**
   * A frame arrived but has nothing to plot (no traces, or traces with no samples). The chart is
   * still rendered — over the placeholder ranges above — with a "No chart data" note on top.
   */
  protected readonly isEmpty = computed(() =>
    !!this.chart() && !this.series().some(s => s.dataset.data.length > 0));

  /**
   * Bar charts (the single-value summary) plot one categorical variant per point. Chart.js
   * `category` scales index into `data.labels`, so the labels are collected across all traces and
   * the points carry the label index as `x`.
   */
  private readonly categoryLabels = computed<string[]>(() => {
    const frame = this.chart();
    if (!this.isBar()) {
      return null;
    }
    const labels: string[] = [];
    frame?.data?.forEach(trace => (trace.x as unknown[] ?? []).forEach(x => {
      const label = `${x ?? ''}`;
      if (!labels.includes(label)) {
        labels.push(label);
      }
    }));
    return labels;
  });

  protected readonly legendItems = computed<LegendItem[]>(() => {
    // One entry per original series; the smoothed entry wins, matching Plotly where the raw
    // line has showlegend:false.
    const byIndex = new Map<number, ScalarSeries>();
    for (const s of this.series()) {
      const existing = byIndex.get(s.originalIndex);
      if (!existing || (s.isSmoothed && !existing.isSmoothed)) {
        byIndex.set(s.originalIndex, s);
      }
    }
    return Array.from(byIndex.values()).map(s => ({
      label: s.label,
      fullName: s.fullName,
      color: s.originalColor,
      hidden: s.hidden,
      colorPickerKey: s.colorPickerKey,
      originalIndex: s.originalIndex
    }));
  });

  protected readonly legendAvailable = computed(() =>
    !this.moveLegendToTitle() && this.legendItems().length > 0);

  protected readonly showLegend = computed(() =>
    this.legendAvailable() && !this.hideLegend() && !this.legendCollapsed());

  protected readonly chartData = computed<ChartData<'line' | 'bar', ScalarDataPoint[]>>(() => ({
    ...(this.categoryLabels() && {labels: this.categoryLabels()}),
    datasets: this.series().map(s => s.dataset)
  }));

  /**
   * Lower bound for a log x axis. With `parsing: false` Chart.js takes a 0 sample (iteration 0, and
   * the first point of every relative-time series) as the data minimum and then falls back to one
   * decade below the max — hiding everything in between. Pinning the bound to the smallest positive
   * x keeps those points; the 0 samples themselves are drawn on the axis edge.
   */
  private readonly minPositiveX = computed(() => {
    let min = Infinity;
    for (const s of this.series()) {
      for (const p of s.dataset.data) {
        if (p.x > 0 && p.x < min) {
          min = p.x;
        }
      }
    }
    return Number.isFinite(min) ? min : undefined;
  });

  /** The x extent of the samples, for widening the axis to the run window without cutting any off. */
  private readonly dataXExtent = computed(() => {
    let min = Infinity;
    let max = -Infinity;
    for (const s of this.series()) {
      for (const p of s.dataset.data) {
        if (Number.isFinite(p.x)) {
          min = Math.min(min, p.x);
          max = Math.max(max, p.x);
        }
      }
    }
    return Number.isFinite(min) ? {min, max} : undefined;
  });

  protected readonly chartOptions = computed<ChartOptions<'line' | 'bar'>>(() => this.buildOptions());

  /**
   * Every toolbar action, in the same left-to-right order as the Plotly modebar it replaces: PNG,
   * zoom, pan, reset zoom, spike lines, hover mode, log, legend, JSON, embed, maximize.
   *
   * Plotly's modebar draws inside the plot area and so was free to overflow the header; this
   * toolbar is real DOM in the header row, so it has to be split between visible buttons and an
   * overflow menu — see `visibleActions` and DROP_ORDER.
   */
  protected readonly toolbarActions = computed<ToolbarAction[]>(() => [
    ...(this.hideDownloadButtons() ? [] : [{
      id: 'downloadPngButton',
      icon: 'al-ico-image',
      label: 'Download PNG',
      run: () => this.downloadImage()
    }]),
    {
      id: 'zoomButton',
      icon: 'al-ico-search',
      label: this.dragTool() === 'zoom' ? 'Disable drag to zoom' : 'Drag a rectangle to zoom',
      active: this.dragTool() === 'zoom',
      run: () => this.dragTool.update(t => t === 'zoom' ? null : 'zoom')
    },
    {
      id: 'panModeButton',
      icon: 'al-ico-drag-pan',
      label: this.dragTool() === 'pan' ? 'Disable drag to pan' : 'Drag to pan',
      active: this.dragTool() === 'pan',
      run: () => this.dragTool.update(t => t === 'pan' ? null : 'pan')
    },
    {
      id: 'resetZoomButton',
      icon: 'al-ico-zoom-to-fit',
      label: 'Reset zoom',
      run: () => this.resetZoom()
    },
    {
      id: 'spikeButton',
      icon: 'al-ico-spike-line',
      label: this.showSpike() ? 'Hide spike lines' : 'Show spike lines',
      active: this.showSpike(),
      run: () => this.toggleSpike()
    },
    {
      id: 'hoverModeButton',
      icon: this.hoverModeIcon(),
      label: this.hoverModeLabel(),
      run: () => this.cycleHoverMode()
    },
    ...(this.logXSupported() ? [{
      id: 'logXScaleButton',
      icon: this.logXScale() ? 'al-ico-chart-logarithmic' : 'al-ico-chart-linear',
      badge: 'X',
      label: this.logXScale() ? 'Switch X axis to Linear scale' : 'Switch X axis to Logarithmic scale',
      active: this.logXScale(),
      run: () => this.toggleLogX()
    }] : []),
    {
      id: 'logScaleButton',
      icon: this.logScale() ? 'al-ico-chart-logarithmic' : 'al-ico-chart-linear',
      badge: 'Y',
      label: this.logScale() ? 'Switch Y axis to Linear scale' : 'Switch Y axis to Logarithmic scale',
      active: this.logScale(),
      run: () => this.toggleLog()
    },
    ...(this.legendAvailable() && !this.hideLegend() ? [{
      id: 'toggleLegendButton',
      icon: 'al-ico-legend',
      label: this.legendCollapsed() ? 'Show legend' : 'Hide legend',
      active: !this.legendCollapsed(),
      run: () => this.toggleLegend()
    }] : []),
    ...(this.hideDownloadButtons() ? [] : [{
      id: 'downloadJsonButton',
      icon: 'al-ico-code-file',
      label: 'Download JSON',
      run: () => this.downloadJson()
    }]),
    ...(this.exportForReport() ? [{
      id: 'embedButton',
      icon: 'al-ico-code-square',
      label: 'Copy embed code',
      run: (event: MouseEvent) => this.embed(event)
    }] : []),
    ...(this.hideMaximize() !== 'hide' && !this.isMaximized() ? [{
      id: 'maximizeButton',
      icon: 'al-ico-maximize',
      label: 'Maximize',
      disabled: this.hideMaximize() === 'disabled',
      run: () => this.maximize()
    }] : [])
  ]);

  /**
   * How many actions fit as buttons. `width()` is the container-assigned chart width; when it is
   * absent (fullscreen viewer, report widget) the toolbar is never the constraint, so all of them
   * are shown.
   */
  private readonly visibleActionCount = computed(() => {
    const width = this.width();
    const actions = this.toolbarActions();
    if (!width) {
      return actions.length;
    }
    const available = width - GRAPH_HORIZONTAL_PADDING - TOOLBAR_RESERVED_WIDTH;
    const fitting = Math.floor(available / TOOLBAR_SLOT_WIDTH);
    // The overflow trigger costs a slot itself, so it only pays off when it hides 2+ actions.
    return fitting >= actions.length ? actions.length : Math.max(fitting - 1, 0);
  });

  /** Ids moved into the overflow menu, in the order they are given up as the chart narrows. */
  private readonly overflowIds = computed(() => {
    const ids = this.toolbarActions().map(a => a.id);
    const dropCount = ids.length - this.visibleActionCount();
    if (dropCount <= 0) {
      return new Set<string>();
    }
    const candidates = DROP_ORDER.filter(id => ids.includes(id));
    return new Set(candidates.slice(0, dropCount));
  });

  // An empty chart has nothing to zoom, export, smooth or maximize, so it offers no actions at all
  // (an empty overflow menu or a row of dead buttons would just look broken).
  protected readonly visibleActions = computed(() => {
    if (this.isEmpty()) {
      return [];
    }
    const overflow = this.overflowIds();
    return this.toolbarActions().filter(a => !overflow.has(a.id));
  });

  protected readonly overflowActions = computed(() => {
    if (this.isEmpty()) {
      return [];
    }
    const overflow = this.overflowIds();
    return this.toolbarActions().filter(a => overflow.has(a.id));
  });

  private crosshairPlugin: Plugin = {
    id: 'scalarCrosshair',
    afterDatasetsDraw: chart => {
      const tooltip = chart.tooltip;
      if (!this.showSpike() || !tooltip?.getActiveElements?.().length) {
        return;
      }
      const {ctx, chartArea: {top, bottom}} = chart;
      const x = tooltip.getActiveElements()[0].element.x;
      ctx.save();
      ctx.beginPath();
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = this.themeColors().tick;
      ctx.moveTo(x, top);
      ctx.lineTo(x, bottom);
      ctx.stroke();
      ctx.restore();
    }
  };
  protected plugins: Plugin[] = [this.crosshairPlugin];

  constructor() {
    super();
    effect(() => {
      this.chartData();
      const options = this.chartOptions();
      queueMicrotask(() => {
        const chart = this.chartRef()?.chart;
        if (!chart) {
          return;
        }
        // Assign options directly instead of relying on ng2-charts' input binding, whose ngOnChanges
        // races this microtask and would leave the zoom plugin reading stale drag-tool state.
        //
        // The zoom plugin keeps the viewport *as* min/max on the scale options, so swapping the
        // options object throws it away: without re-applying it, arming the zoom or pan tool — or
        // any other preference toggle, all of which rebuild the options — would snap the chart back
        // to the full range. `capturedZoom` has to come from the gesture callbacks rather than a
        // read here: by the time this microtask runs, ng2-charts' own ngOnChanges has already
        // merged the fresh scales in, so the live chart no longer reports being zoomed.
        chart.options = options;
        chart.update('none');
        if (this.capturedZoom) {
          this.applyZoom(this.capturedZoom);
        }
      });
    });

    // Hidden series are tracked by trace index and the container reuses component instances across
    // charts (its @for tracks by title + trace count), so the set has to be dropped when the
    // identifier changes. Keyed off `identifier()` rather than `chart()`, which changes on every
    // data refresh and would clear the user's legend state on each poll.
    explicitEffect([this.identifier], () => this.hiddenIndices.set(new Set()));

    // The container re-creates the frame on every data refresh, which resets the axes. Plotly kept
    // the viewport through `layout.uirevision`; here the zoom window is captured and re-applied.
    effect(() => {
      this.chart();
      if (this.isEmpty()) {
        // Nothing to restore a viewport onto — and a window captured before the data went away must
        // not be re-applied over the placeholder ranges.
        this.capturedZoom = null;
        return;
      }
      const zoom = untracked(() => this.capturedZoom);
      if (!zoom) {
        return;
      }
      queueMicrotask(() => this.applyZoom(zoom));
    });
  }

  private capturedZoom: Record<string, { min: number; max: number }> = null;

  private captureZoom() {
    const chart = this.chartRef()?.chart as unknown as {
      isZoomedOrPanned?: () => boolean;
      getZoomedScaleBounds?: () => Record<string, { min: number; max: number }>;
    };
    this.capturedZoom = chart?.isZoomedOrPanned?.() ? chart.getZoomedScaleBounds?.() ?? null : null;
  }

  private applyZoom(bounds: Record<string, { min: number; max: number }>) {
    const chart = this.chartRef()?.chart as unknown as {
      zoomScale?: (id: string, range: { min: number; max: number }, transition?: string) => void;
    };
    Object.entries(bounds).forEach(([id, range]) => {
      if (range?.min !== undefined && range?.max !== undefined) {
        chart?.zoomScale?.(id, range, 'none');
      }
    });
  }

  private isBar(): boolean {
    return this.chart()?.data?.[0]?.type === 'bar';
  }

  private buildSeries(): ScalarSeries[] {
    const frame = this.chart();
    if (!frame?.data?.length) {
      return [];
    }
    const graph = cloneDeep(frame);
    const isBar = graph.data[0]?.type === 'bar';
    const isCompare = this.isCompare();
    const smoothWeight = this.smoothWeight() ?? 0;
    const smoothType = this.smoothType();
    const smoothSigma = this.smoothSigma() ?? 2;
    const smoothing = smoothWeight > 0 && !isBar;
    const hiddenIndices = this.hiddenIndices();
    const labels = this.categoryLabels();

    if (isCompare) {
      graph.data = this.addIdToDuplicateExperiments(graph);
    }
    const timeUnit = chooseTimeUnit(graph.data as unknown as { x?: number[] }[]) as { time: number; str: string };

    const series: ScalarSeries[] = [];
    graph.data.forEach((trace, i) => {
      const label = (trace.name || this.computeTitle(graph) || '').trim();
      const task = trace.task ?? graph.task;
      const colorKey = generateColorKey(label, task, trace.colorKey, isCompare);
      const colorPickerKey = colorKey;
      const originalColor = isCompare ? undefined : this.getOriginalColor(trace);

      const rgb = this.resolveColor(colorKey, originalColor);
      const points = this.buildPoints(trace, timeUnit, labels);
      const hidden = hiddenIndices.has(i) || trace.visible === 'legendonly';
      // The container dims non-highlighted compared runs through trace.opacity.
      const alpha = trace.opacity ?? 1;

      const rawColor = this.rawLineColor(rgb, smoothing, alpha);
      series.push({
        originalIndex: i,
        colorKey,
        colorPickerKey,
        originalColor: this.rgbString(rgb),
        label,
        fullName: trace.fullName ?? label,
        isSmoothed: false,
        faded: smoothing,
        hidden,
        dataset: this.toDataset(trace, label, points, rawColor, isBar, hidden, smoothing)
      });

      if (smoothing) {
        const smoothedY = getSmoothedLine(trace.y as unknown as number[], smoothWeight, smoothType, smoothSigma);
        const smoothedPoints = points.map((p, idx) => ({x: p.x, y: smoothedY[idx]}));
        series.push({
          originalIndex: i,
          colorKey,
          colorPickerKey,
          originalColor: this.rgbString(rgb),
          label: `${label} (Smoothed)`,
          fullName: `${trace.fullName ?? label} (Smoothed)`,
          isSmoothed: true,
          faded: false,
          hidden,
          dataset: this.toDataset(trace, `${label} (Smoothed)`, smoothedPoints, this.rgbString(rgb, alpha), isBar, hidden, false)
        });
      }
    });
    return series;
  }

  /**
   * Normalizes the frame's x values to plain numbers, which is what `parsing: false` requires:
   * wall-time frames arrive as `Date` objects, relative-time frames as epoch ms (rebased to the
   * first sample), and bar charts as category labels (mapped to their label index).
   */
  private buildPoints(trace: ExtData, timeUnit: { time: number; str: string }, labels: string[]): ScalarDataPoint[] {
    const xs = (trace.x ?? []) as (number | string | Date)[];
    const ys = (trace.y ?? []) as number[];
    const isTimestamp = this.xAxisType() === ScalarKeyEnum.Timestamp;
    const zeroTime = isTimestamp ? Number(xs[0]) : 0;
    return xs.map((x, i) => {
      let value: number;
      if (labels) {
        value = labels.indexOf(`${x ?? ''}`);
      } else if (isTimestamp && zeroTime > 0) {
        value = (Number(x) - zeroTime) / timeUnit.time;
      } else {
        value = Number(x);
      }
      return {x: value, y: ys[i]};
    });
  }

  private toDataset(
    trace: ExtData,
    label: string,
    points: ScalarDataPoint[],
    color: string,
    isBar: boolean,
    hidden: boolean,
    faded: boolean
  ): ChartDataset<'line' | 'bar', ScalarDataPoint[]> {
    const width = this.isCompare() ? this.normalizeLineWidth(this.lineWidth()) : (trace.line?.width ?? 1);
    return {
      type: isBar ? 'bar' : 'line',
      label,
      data: points,
      borderColor: color,
      backgroundColor: color,
      borderWidth: width ?? 1,
      pointRadius: points.length < 2 ? 3 : 0,
      pointHoverRadius: 4,
      pointBackgroundColor: color,
      tension: 0,
      spanGaps: true,
      hidden,
      // faded original line sits behind the smoothed one
      ...(faded && {order: 1}),
      ...(!faded && {order: 0})
    } as ChartDataset<'line' | 'bar', ScalarDataPoint[]>;
  }

  private buildOptions(): ChartOptions<'line' | 'bar'> {
    const colors = this.themeColors();
    const isBar = this.isBar();
    const hoverMode = this.hoverMode();
    const closest = hoverMode === 'closest';
    // The index modes report every series at the hovered x, matched by x value rather than by array
    // index — see registerXValueInteractionMode for why Chart.js' own `index` mode isn't that.
    const interactionMode = closest ? 'nearest' : X_VALUE_INTERACTION_MODE;
    // "closest" reports one sample, so it has to measure the pointer distance in both axes: with the
    // x-only metric every series ties at the hovered x, and Chart.js returns all of the tied items —
    // which made the mode list every dataset, exactly like "x". The index modes stay on the x metric.
    const interactionAxis = closest ? 'xy' : 'x';
    const unified = hoverMode === 'x unified';
    const empty = this.isEmpty();
    // The placeholder x window starts at 0, which a log axis cannot show — an empty chart stays linear.
    const logX = this.logXScale() && !empty;
    const xRange = empty ? this.emptyXRange() : this.runXRange();
    return {
      animation: false,
      maintainAspectRatio: false,
      responsive: true,
      normalized: true,
      parsing: false,
      layout: {padding: this.noMargins() ? 8 : 16},
      interaction: {
        intersect: false,
        mode: interactionMode,
        axis: interactionAxis
      },
      scales: {
        x: {
          // The single-value (Summary) bars have no x of their own, so they stay a category axis
          // whatever the horizontal-axis setting — on a time axis their index 0 lands on epoch 0.
          type: isBar ? 'category' : (this.xAxisType() === ScalarKeyEnum.IsoTime ? 'time' : (logX ? 'logarithmic' : 'linear')),
          ...(logX && this.minPositiveX() !== undefined && {min: this.minPositiveX()}),
          title: {display: !!this.xAxisTitle(), text: this.xAxisTitle(), color: colors.font},
          ticks: {color: colors.tick, autoSkip: true, maxRotation: 0, maxTicksLimit: this.tickLimit('x')},
          border: {color: colors.lines},
          grid: {color: colors.lines},
          ...(xRange && {...xRange, afterBuildTicks: this.alignFirstTickToAxis})
        },
        y: {
          type: this.logScale() ? 'logarithmic' : 'linear',
          ...(empty && EMPTY_RANGE_Y),
          title: {display: !!this.yAxisTitle(), text: this.yAxisTitle(), color: colors.font},
          ticks: {
            // The placeholder scale is invented, so a bare empty state keeps the grid but drops the
            // numbers that would suggest the chart is showing a real range.
            display: !(empty && this.bareEmptyState()),
            color: colors.tick,
            maxTicksLimit: this.tickLimit('y'),
            callback: value => this.formatYTick(value as number)
          },
          border: {color: colors.lines},
          grid: {color: colors.lines}
        }
      },
      plugins: {
        legend: {display: false},
        // Downsamples long scalar series before drawing; ignored for bar charts (category x scale).
        decimation: {enabled: !isBar, algorithm: 'min-max'},
        tooltip: {
          enabled: !unified,
          external: unified ? context => this.unifiedTooltipHandler(context) : undefined,
          mode: interactionMode,
          intersect: false,
          // Mirrors `interaction` (which the tooltip does inherit from) alongside mode/intersect, so
          // the three options that decide what a hover reports stay readable in one place.
          axis: interactionAxis,
          // "x unified" lists every series, so its box has no single sample to sit on: anchor it to
          // the pointer, which also keeps it from jumping vertically along a jagged series (the
          // crosshair still marks the sample). "x" and "closest" keep Chart.js' `average`
          // positioner, which puts the caret on the sample(s) being reported, as Plotly does.
          position: unified ? 'cursor' : 'average',
          // Series order (which matches the legend), not value order: sorting by value made rows
          // swap places whenever two lines crossed while traversing the chart.
          itemSort: (a, b) => a.datasetIndex - b.datasetIndex
        },
        // Zooming and panning are off while there is nothing to plot: they would only drag the
        // placeholder window around (and the captured viewport would then survive into real data).
        zoom: {
          zoom: {
            // Ctrl is always required for wheel-zoom, whichever drag tool is armed: the scalars page
            // stacks charts down a scrolling page, and a plain wheel has to pass through to it.
            // (Plotly asked for no modifier because it left wheel-zoom off entirely.)
            wheel: {enabled: !empty, modifierKey: 'ctrl'},
            drag: {enabled: !empty && this.dragTool() === 'zoom'},
            pinch: {enabled: !empty},
            mode: 'xy',
            onZoomComplete: () => this.captureZoom()
          },
          pan: {enabled: !empty && this.dragTool() === 'pan', mode: 'xy', onPanComplete: () => this.captureZoom()}
        }
      }
    } as ChartOptions<'line' | 'bar'>;
  }

  /**
   * Renders Plotly's "x unified" hover: one box listing every series at the hovered x. Chart.js has
   * no equivalent mode, so the canvas tooltip is replaced by a DOM overlay (same approach as
   * `sm-line-chart`).
   */
  private unifiedTooltipHandler({chart, tooltip}: { chart: Chart; tooltip: TooltipModel<'line' | 'bar'> }) {
    if (!tooltip.opacity || !tooltip.dataPoints?.length) {
      this.unifiedTooltip.set(null);
      this.changeDetector.markForCheck();
      return;
    }
    this.unifiedTooltip.set({
      title: tooltip.title?.join(', ') ?? '',
      rows: tooltip.dataPoints.map((point, i) => ({
        label: point.dataset.label ?? '',
        value: point.formattedValue,
        color: (tooltip.labelColors[i]?.borderColor ?? tooltip.labelColors[i]?.backgroundColor) as string
      })),
      position: this.unifiedTooltipPosition(chart, tooltip)
    });
    this.changeDetector.markForCheck();
  }

  /**
   * Places the unified box next to the pointer (`caretX`/`caretY` come from the `cursor`
   * positioner), flipping it to the other side of the pointer rather than letting it leave the
   * canvas. The box is measured from its previous render, so the very first hover falls back to
   * the CSS max-width.
   */
  private unifiedTooltipPosition(chart: Chart, tooltip: TooltipModel<'line' | 'bar'>): { x: number; y: number } {
    const {width: canvasWidth, height: canvasHeight} = chart.canvas.getBoundingClientRect();
    const box = this.unifiedTooltipRef()?.nativeElement;
    const boxWidth = box?.offsetWidth ?? 320;
    const boxHeight = box?.offsetHeight ?? 0;

    let x = tooltip.caretX + CURSOR_TOOLTIP_OFFSET;
    if (x + boxWidth > canvasWidth) {
      x = tooltip.caretX - CURSOR_TOOLTIP_OFFSET - boxWidth;
    }
    let y = tooltip.caretY + CURSOR_TOOLTIP_OFFSET;
    if (y + boxHeight > canvasHeight) {
      y = tooltip.caretY - CURSOR_TOOLTIP_OFFSET - boxHeight;
    }
    return {x: Math.max(0, x), y: Math.max(0, y)};
  }

  /**
   * The placeholder x window for an empty frame, expressed in whatever the axis measures: wall clock
   * covers the run (`runStart` to `runEnd`, or to "now" while it is live — at least an hour, so a
   * run that just started still gets a readable axis; without a run start it is the hour up to
   * "now"), the relative axis counts an hour up from zero (`chooseTimeUnit` falls back to seconds
   * without samples, so the hour is 3600 of them), and an iteration axis just gets 0–10.
   */
  private emptyXRange(): { min: number; max: number } {
    switch (this.xAxisType()) {
      case ScalarKeyEnum.IsoTime: {
        const start = this.runStart() ?? Date.now() - EMPTY_RANGE_HOUR_MS;
        const end = this.runEnd() ?? Date.now();
        return {min: start, max: Math.max(end, start + EMPTY_RANGE_HOUR_MS)};
      }
      case ScalarKeyEnum.Timestamp:
        return {min: 0, max: EMPTY_RANGE_HOUR_MS / 1000};
      default:
        return {min: 0, max: EMPTY_RANGE_ITERATIONS};
    }
  }

  /**
   * The wall-time window for a frame with samples when the host gave the run's start: the run, from
   * `runStart` to `runEnd` (or "now" while it is live), widened as needed so no sample falls outside
   * it. `undefined` leaves the axis auto-ranged around the samples — every other axis, and hosts
   * that don't pass a run.
   */
  private runXRange(): { min: number; max: number } | undefined {
    const start = this.runStart();
    const extent = this.dataXExtent();
    if (this.xAxisType() !== ScalarKeyEnum.IsoTime || this.isBar() || start === undefined || !extent) {
      return undefined;
    }
    const end = this.runEnd() ?? Date.now();
    return {min: Math.min(start, extent.min), max: Math.max(end, extent.max)};
  }

  /**
   * Chart.js' "nice number" tick generator can pick a first tick above the scale's actual min
   * (e.g. the placeholder wall-time window rarely starts on a round 10-minute mark), leaving a gap
   * between the y axis and the first vertical grid line. Empty states have no data to protect, so
   * a tick is simply forced onto the boundary.
   */
  private alignFirstTickToAxis(axis: Scale) {
    if (typeof axis.min !== 'number' || !axis.ticks.length || axis.ticks[0].value === axis.min) {
      return;
    }
    axis.ticks.unshift({value: axis.min} as Tick);
  }

  /**
   * Approximates Plotly's tick density (~1 tick per 80px vertically / 100px horizontally, x labels
   * being wider) so the Chart.js axes don't render a denser grid than the old charts.
   */
  private tickLimit(axis: 'x' | 'y'): number {
    const px = axis === 'y' ? this.height() : this.width();
    const perTick = axis === 'y' ? 80 : 100;
    if (!px || px <= 0) {
      return axis === 'y' ? 6 : 8;
    }
    return Math.max(3, Math.min(11, Math.round(px / perTick)));
  }

  private resolveColor(colorKey: string, originalColor?: string): number[] {
    const cached = this.colorHash.colorsSignal()?.[colorKey];
    if (cached) {
      return cached;
    }
    if (originalColor) {
      const c = new TinyColor(originalColor).toRgb();
      return [c.r, c.g, c.b];
    }
    return this.colorHash.initColor(colorKey, null, this.isDarkTheme());
  }

  private rawLineColor(rgb: number[], smoothing: boolean, alpha: number): string {
    if (!smoothing) {
      return this.rgbString(rgb, alpha);
    }
    if (this.showOriginals() === false) {
      return new TinyColor({r: rgb[0], g: rgb[1], b: rgb[2]}).setAlpha(0).toRgbString();
    }
    // Fade the raw line so the smoothed line stands out (mirrors _reColorTrace lightening).
    const hsl = new TinyColor({r: rgb[0], g: rgb[1], b: rgb[2]}).toHsl();
    hsl.l = this.isDarkTheme() ? (hsl.l < 0.20 ? hsl.l : 0.20) : (hsl.l > 0.8 ? hsl.l : 0.8);
    return new TinyColor(hsl).setAlpha(alpha).toRgbString();
  }

  private rgbString(rgb: number[], alpha = 1): string {
    return alpha < 1 ? `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})` : `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
  }

  private getOriginalColor(trace: ExtData): string {
    return (trace.marker?.color || trace.line?.color) as string;
  }

  private normalizeLineWidth(value: number): number | null {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) {
      return null;
    }
    return Math.min(7, Math.max(0.5, numeric));
  }

  private xAxisTitle(): string {
    const frame = this.chart();
    if (!frame || frame.layout?.type === 'singleValues') {
      return '';
    }
    switch (this.xAxisType()) {
      case ScalarKeyEnum.Iter:
        return frame.data?.[0]?.x_axis_label ?? 'Iterations';
      case ScalarKeyEnum.IsoTime:
        return 'Wall Time';
      case ScalarKeyEnum.Timestamp: {
        const timeUnit = chooseTimeUnit(frame.data as unknown as { x?: number[] }[]);
        return timeUnit?.str ? `${timeUnit.str} From Start` : 'Relative Time';
      }
      default:
        return '';
    }
  }

  private yAxisTitle(): string {
    const y = this.chart()?.layout?.yaxis?.title;
    if (!y) {
      return '';
    }
    return typeof y === 'string' ? y : (y as { text?: string }).text ?? '';
  }

  /**
   * Caps tick labels at two decimals, so a panned or oddly-bounded axis doesn't print tails like
   * `2.4821002386634934`. Values under 0.01 fall back to two significant digits instead — scalar
   * series often live in tiny ranges, where two decimals would collapse every tick to `0`.
   */
  private formatYTick(value: number): string {
    const tickformat = (this.chart()?.layout?.yaxis as { tickformat?: string })?.tickformat;
    if (!Number.isFinite(value)) {
      return `${value}`;
    }
    if (tickformat === '.1e') {
      return value.toExponential(1);
    }
    if (Number.isInteger(value)) {
      return `${value}`;
    }
    return `${Number(Math.abs(value) >= 0.01 ? value.toFixed(2) : value.toPrecision(2))}`;
  }

  private computeTitle(graph: ExtFrame): string {
    if (this.hideTitle() && this.graphTitle()) {
      return this.graphTitle();
    }
    const raw = graph?.layout?.title;
    const title = typeof raw === 'string' ? raw : (raw as { text?: string })?.text;
    return (title ?? '').trim();
  }

  protected toggleSeries(item: LegendItem) {
    // Toggles against the *resolved* hidden set, not `hiddenIndices` alone: a trace can also arrive
    // hidden from the container as `visible: 'legendonly'`. Ignoring those would drop them from the
    // emit (the container un-hides them) and make the first click on one a visible no-op.
    const hidden = this.hiddenSeriesIndices();
    if (hidden.has(item.originalIndex)) {
      hidden.delete(item.originalIndex);
    } else {
      hidden.add(item.originalIndex);
    }
    this.hiddenIndices.set(hidden);
    this.hiddenTracesChanged.emit(Array.from(hidden).sort((a, b) => a - b));
  }

  private hiddenSeriesIndices(): Set<number> {
    return new Set(this.series().filter(s => !s.isSmoothed && s.hidden).map(s => s.originalIndex));
  }

  /**
   * Double-clicking a legend label isolates that series, hiding every other one — a second
   * double-click (this series already the only one showing) reveals them all again.
   *
   * Reads current visibility through `hiddenSeriesIndices()`/`originalIndex` rather than the
   * passed-in `item.hidden`: a double-click's two `click` events land first and can each flip that
   * same item's own hidden flag (toggling it off then back on), so by the time this handler runs
   * the `item` object the template bound it with may already be one render behind reality.
   */
  protected isolateSeries(item: LegendItem) {
    const hidden = this.hiddenSeriesIndices();
    const others = this.legendItems().filter(i => i.originalIndex !== item.originalIndex);
    const alreadyIsolated = !hidden.has(item.originalIndex) && others.every(i => hidden.has(i.originalIndex));
    const next = alreadyIsolated ? new Set<number>() : new Set(others.map(i => i.originalIndex));
    this.hiddenIndices.set(next);
    this.hiddenTracesChanged.emit(Array.from(next).sort((a, b) => a - b));
  }

  protected toggleLog() {
    const log = !this.logScale();
    // Toolbar toggles keep the viewport (see the options effect), but a y window captured on one
    // scale doesn't transfer to the other — a linear window can even include values a log axis
    // cannot show. Only the x zoom carries over.
    if (this.capturedZoom) {
      const bounds = {...this.capturedZoom};
      delete bounds.y;
      this.capturedZoom = bounds;
    }
    this.chartSettings.update(s => ({...s, log}));
    this.chartPreferencesChanged.emit({log});
  }

  /** Same as `toggleLog`, for the x axis: the x zoom window is dropped and the y one carries over. */
  protected toggleLogX() {
    const logX = !this.logXScale();
    if (this.capturedZoom) {
      const bounds = {...this.capturedZoom};
      delete bounds.x;
      this.capturedZoom = bounds;
    }
    this.chartSettings.update(s => ({...s, logX}));
    this.chartPreferencesChanged.emit({logX});
  }

  protected toggleLegend() {
    this.legendCollapsed.update(v => !v);
  }

  protected toggleSpike() {
    const showSpike = !this.showSpike();
    this.chartSettings.update(s => ({...s, showSpike}));
    this.chartPreferencesChanged.emit({showSpike});
  }

  protected cycleHoverMode() {
    const current = this.hoverMode();
    const next: ChartHoverModeEnum = current === 'closest' ? 'x' : current === 'x' ? 'x unified' : 'closest';
    this.unifiedTooltip.set(null);
    this.chartSettings.update(s => ({...s, hoverMode: next}));
    this.chartPreferencesChanged.emit({hoverMode: next});
  }

  protected resetZoom() {
    this.capturedZoom = null;
    (this.chartRef()?.chart as unknown as { resetZoom?: () => void })?.resetZoom?.();
  }

  /**
   * Chart.js exports at the canvas' own resolution, so the chart is temporarily re-rendered at
   * `PNG_EXPORT_SCALE` device-pixel-ratio to match Plotly's scale-3 PNG.
   */
  protected downloadImage() {
    const chart = this.chartRef()?.chart;
    if (!chart) {
      return;
    }
    const originalRatio = chart.options.devicePixelRatio;
    chart.options.devicePixelRatio = PNG_EXPORT_SCALE;
    chart.resize();
    chart.draw();
    const image = chart.toBase64Image('image/png', 1);
    chart.options.devicePixelRatio = originalRatio;
    chart.resize();
    download(image, `${this.exportName()}.png`);
  }

  protected downloadJson() {
    const frame = this.chart();
    if (!frame) {
      return;
    }
    const timeUnit = chooseTimeUnit(frame.data as unknown as { x?: number[] }[]) as { time: number; str: string };
    const data = frame.data.map(trace => {
      if (this.xAxisType() === ScalarKeyEnum.Timestamp && trace.name) {
        const zeroTime = (trace.x?.[0] as number) ?? 0;
        return {...trace, x: (trace.x as number[]).map(t => (t - zeroTime) / timeUnit.time)};
      }
      return trace;
    });
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(data));
    download(dataStr, `${this.exportName()}.json`);
  }

  protected embed(event: MouseEvent) {
    const domRect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    this.createEmbedCode.emit({xaxis: this.xAxisType(), domRect});
  }

  protected maximize() {
    const frame = this.chart();
    this.maximizeClicked.emit({
      ...(this.exportForReport() && {
        embedFunction: (data: { xaxis: ScalarKeyEnum; domRect: DOMRect }) =>
          this.createEmbedCode.emit({xaxis: data.xaxis, domRect: data.domRect})
      }),
      chart: cloneDeep(frame),
      id: this.identifier(),
      xAxisType: this.xAxisType() as unknown as GraphViewerData['xAxisType'],
      lineWidth: this.lineWidth(),
      chartSettings: this.chartSettings(),
      smoothWeight: this.smoothWeight(),
      smoothType: this.smoothType(),
      hideNavigation: this.disableNavigation(),
      isCompare: this.isCompare(),
      moveLegendToTitle: this.moveLegendToTitle(),
      legendConfiguration: this.legendConfiguration(),
      darkTheme: this.darkTheme(),
      runStart: this.runStart(),
      runEnd: this.runEnd(),
      dialogTitle: this.graphTitle(),
      showOrigin: this.showOriginals()
    } as GraphViewerData);
  }

  private exportName(): string {
    const frame = this.chart();
    const title = this.computeTitle(frame);
    if (title) {
      return title;
    }
    const metric = frame?.metric?.trim();
    const variant = frame?.variant?.trim();
    if (metric && variant) {
      return `${metric} - ${variant}`;
    }
    return metric || variant || 'chart';
  }

  protected truncate(label: string): string {
    const max = this.legendStringLength();
    return label.length > max ? `${label.slice(0, max)}…` : label;
  }

  public override redrawPlot() {
    this.chartRef()?.chart?.resize();
    this.chartRef()?.chart?.update();
  }

  /** Chart.js has no deferred draw queue, so a refresh request is served straight away. */
  public override markForRefresh() {
    this.redrawPlot();
  }

  public override getFrame(): ExtFrame {
    return this.chart();
  }

  public override getPrimaryTraceColor(): string {
    return this.legendItems()[0]?.color ?? null;
  }

  public override isPrimaryColorArray(): boolean {
    // Scalar traces always resolve to a single rgb string per series.
    return false;
  }

  public override getTitleColorKey(): string {
    return this.legendItems()[0]?.colorPickerKey ?? null;
  }
}
