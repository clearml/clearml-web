import {Subject, Subscription} from 'rxjs';
import {Component, computed, inject, input, OnDestroy} from '@angular/core';
import plotly from 'plotly.js';
import {selectScaleFactor, selectThemeColors, selectThemeMode} from '@common/core/reducers/view.reducer';
import {Store} from '@ngrx/store';
import {explicitEffect} from 'ngxtension/explicit-effect';
import {ChartHoverModeEnum} from '@common/experiments/shared/common-experiments.const';
import {getAllThemeColors} from '@common/shared/utils/theme-colors';

/**
 * Renderer-agnostic graph foundation shared by the Plotly renderer (`sm-single-graph`)
 * and the Chart.js scalar renderer (`sm-scalar-graph`). Library-specific behavior
 * (Plotly trace recoloring, Chart.js datasets) lives in the concrete subclasses.
 */

/** Design-system token keys (from `styles/customizations/colors.scss`) driving each chart color. */
const THEME_COLOR_TOKENS = {
  font: 'on-surface',
  lines: 'outline-variant',
  tick: 'on-surface-variant',
  legend: 'on-surface-variant',
  icon: 'primary',
  iconActive: 'on-primary-container',
  surface: 'surface',
  // Hover-label pair, same tokens `mat-tooltip` and the scalar renderer's tooltip use.
  tooltip: 'inverse-surface',
  onTooltip: 'inverse-on-surface',
} as const;

/**
 * Used only when the token can't be read at all — the store slice is empty and the live DOM read
 * came back blank (happens in unit tests and before the theme stylesheet is applied). Without them
 * the canvas renderers get `undefined` and silently drop axes/grid lines. Kept per theme so the
 * last-resort path doesn't paint light text and grid lines onto a dark surface.
 */
const THEME_COLOR_FALLBACKS: Record<'light' | 'dark', Record<keyof typeof THEME_COLOR_TOKENS, string>> = {
  light: {
    font: '#1a1e2c',
    lines: '#c2c9d6',
    tick: '#5a658e',
    legend: '#5a658e',
    icon: '#4d66ff',
    iconActive: '#1a1e2c',
    surface: 'transparent',
    tooltip: '#2f3033',
    onTooltip: '#f1f0f4',
  },
  dark: {
    font: '#e3e2e6',
    lines: '#282c33',
    tick: '#9ea1a8',
    legend: '#bfc7d5',
    icon: '#a1c9ff',
    iconActive: '#fff',
    surface: '#0d0e15',
    tooltip: '#e3e2e6',
    onTooltip: '#2f3033',
  },
};

export type GraphThemeColors = Record<keyof typeof THEME_COLOR_TOKENS, string> & {polarbgcolor: string};

export interface VisibleExtFrame extends ExtFrame {
  id: string;
}

export interface ExtFrame extends Omit<plotly.Frame, 'data' | 'layout'> {
  iter: number;
  metric: string;
  task: string;
  timestamp: number;
  type: string;
  variant: string;
  variants?: string[];
  worker: string;
  data: ExtData[];
  layout: Partial<ExtLayout>;
  config: Partial<plotly.Config>;
  tags?: string[];
  plot_str?: string;
  colorKey?: string;
  id?: string;
}

/**
 * A scalar frame with nothing in it, for a metric that hasn't been reported yet. `sm-scalar-graph`
 * draws its empty state for such a frame — placeholder axes plus a "No chart data" note — so
 * containers should pass this instead of dropping the chart altogether.
 */
export const emptyScalarFrame = (): ExtFrame => ({
  type: 'scalar',
  layout: {type: 'scalar'},
  data: [],
  config: {}
} as ExtFrame);

/**
 * A plot frame with nothing in it: `sm-single-graph` draws the grid alone — no traces, no tick
 * labels and no legend, since every value on those axes would be invented. Application report
 * panels pass this for a plot their instance hasn't reported yet.
 */
export const emptyPlotFrame = (): ExtFrame => ({
  type: 'plot',
  layout: {
    type: 'plot',
    showlegend: false,
    xaxis: {showticklabels: false, zeroline: false, range: [0, 1]},
    yaxis: {showticklabels: false, zeroline: false, range: [0, 1]},
    // Overrides sm-single-graph's default left margin (l:70), which exists to make room for
    // y tick labels — this frame hides those, so the usual left margin just reads as dead
    // whitespace around the placeholder grid.
    margin: {l: 24, r: 24, t: 60, b: 90, pad: 0, autoexpand: true}
  },
  data: [],
  config: {}
} as unknown as ExtFrame);

export interface ExtLegend extends plotly.Legend {
  valign: 'top' | 'middle' | 'bottom';
  itemwidth: number;
}

export interface ExtLayout extends Omit<plotly.Layout, 'legend'> {
  type: string;
  legend: Partial<ExtLegend>;
  uirevision: number | string;
  name: string;
}

export interface BinaryArray {
  bdata?: string;
  dtype?: string;
}

export interface ExtData extends plotly.PlotData {
  task: string;
  // Plotly table cell/header configs — intentionally loose (mirrors the upstream figure shape).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  cells: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  header: any;
  name: string;
  colorKey?: string;
  isSmoothed: boolean;
  originalMetric?: string;
  fakePlot?: boolean;
  seriesName?: string;
  originalColor?: string;
  fullName?: string;
  x_axis_label?: string;
}

export interface ChartPreferences {
  log?: boolean;
  logX?: boolean;
  hoverMode?: ChartHoverModeEnum;
  showSpike?: boolean;
}

@Component({
  selector: 'sm-base-graph',
  template: ''
})
export abstract class GraphBaseComponent implements OnDestroy {

  store = inject(Store);
  public scaleFactor = this.store.selectSignal(selectScaleFactor);

  protected sub = new Subscription();
  public isSmooth = false;
  public shouldRefresh = false;
  protected drawGraph$ = new Subject<{ forceRedraw?: boolean; forceSkipReact?: boolean; noTimer?: boolean }>();
  public alreadyDrawn = false;

  darkTheme = input<boolean>(null);
  isCompare = input(false);
  showOriginals = input(true);

  theme = this.store.selectSignal(selectThemeMode);
  protected isDarkTheme = computed(() => this.darkTheme() ?? this.theme() === 'dark');
  private storeThemeColors = this.store.selectSignal(selectThemeColors);

  protected themeColors = computed((): GraphThemeColors => {
    // Falls back to reading the `--color-*` properties live off the DOM for the pre-hydration
    // window before the store slice is set (e.g. the standalone report-widgets bootstrap).
    const fallbacks = THEME_COLOR_FALLBACKS[this.isDarkTheme() ? 'dark' : 'light'];
    const colors = this.storeThemeColors() ?? getAllThemeColors();
    const resolve = (key: keyof typeof THEME_COLOR_TOKENS) =>
      colors?.[THEME_COLOR_TOKENS[key]]?.trim() || fallbacks[key];
    return {
      font: resolve('font'),
      lines: resolve('lines'),
      tick: resolve('tick'),
      legend: resolve('legend'),
      icon: resolve('icon'),
      iconActive: resolve('iconActive'),
      surface: resolve('surface'),
      tooltip: resolve('tooltip'),
      onTooltip: resolve('onTooltip'),
      polarbgcolor: 'transparent',
    };
  });

  protected constructor() {
    explicitEffect(
      [this.isDarkTheme],
      () => {
        this.shouldRefresh = true;
        this.alreadyDrawn = false;
        this.drawGraph$.next({noTimer: true});
      });
  }

  /**
   * Disambiguates identically-named series across compared experiments by appending a short
   * task id, and recomputes `colorKey` so each series keeps a stable color.
   */
  public addIdToDuplicateExperiments(chart: ExtFrame): ExtData[] {
    const data = chart.data;
    const taskId = chart.task;
    const namesHash: Record<string, number[]> = {};
    for (let i = 0; i < data.length; i++) {
      if (data[0].type === 'parcoords' || !data[i].name || data[i].name === chart.variant || data[i].name.endsWith('</span>') || data[i].name.endsWith(`.${(data[i].task || taskId).substring(0, 6)}`)) {
        continue;
      }
      const name = data[i].name;
      if (namesHash[name] && name !== data[i].legendgroup && data[i].showlegend !== false) {
        namesHash[name].push(i);
      } else {
        namesHash[name] = [i];
      }
    }
    const filtered = Object.entries(namesHash).filter(entry => entry[1].length > 1);
    const duplicateIndexes = filtered.reduce<number[]>((acc, entry) => acc.concat(entry[1]), []);
    const merged = [...duplicateIndexes];

    for (const key of merged) {
      data[key].colorKey = data[key].colorKey ?? data[key].name;
      // Warning: "data[key].task" in compare case. taskId in subplots (multiple plots with same name)
      if (data[key].task || taskId) {
        data[key].name = `${data[key].name}.${(data[key].task || taskId).substring(0, 6)}`;
      }
    }

    // Case all series in plot has same colorKey (same task name)
    const duplicateColorKey = Array.from(new Set(data.map(plot => plot.colorKey))).length < data.filter(plot => !plot.isSmoothed).length;
    if (duplicateColorKey && chart.variants?.length > 0) {
      data.forEach((plot => plot.colorKey = plot.name));
    }

    return data;
  }

  /**
   * Redraw hook the container calls on every child during layout/resize, without knowing which
   * renderer backs the chart. Default pokes the shared redraw signal the Plotly renderers react to.
   */
  public redrawPlot(): void {
    this.drawGraph$.next({forceRedraw: true, forceSkipReact: false});
  }

  /**
   * Tells the renderer its next draw must be a full one. The Plotly pipeline consumes
   * `shouldRefresh` on its own schedule; canvas renderers have no such queue and redraw immediately.
   */
  public markForRefresh(): void {
    this.shouldRefresh = true;
  }

  public getFrame(): ExtFrame {
    return null;
  }

  /** Color of the primary displayed series — the fullscreen viewer paints its title dot with it. */
  public getPrimaryTraceColor(): string {
    return null;
  }

  /** True when the primary series color is an array (per-point colors), which suppresses the dot. */
  public isPrimaryColorArray(): boolean {
    return false;
  }

  public getTitleColorKey(): string {
    return null;
  }

  ngOnDestroy(): void {
    this.sub.unsubscribe();
  }

}
