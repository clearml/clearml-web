import {Component, computed, inject} from '@angular/core';
import {ChartData, ChartOptions, ChartType, FontSpec, Scale, Tick, TooltipItem} from 'chart.js';
import {BaseChartDirective} from 'ng2-charts';
import {chartProviders} from '@common/shared/components/charts/chart-providers';
import {Store} from '@ngrx/store';
import {selectDarkTheme, selectThemeColors} from '@common/core/reducers/view.reducer';
import {selectMetricValuesChartData, selectShowMetricValuesChart} from '@common/experiments-compare/reducers';
import {getAllThemeColors} from '@common/shared/utils/theme-colors';

/** Width one task's bar gets inside a variant group, used to size the scrollable canvas. */
const BAR_WIDTH = 16;
const MIN_GROUP_WIDTH = 64;
const AXIS_GUTTER = 88;
/** Breathing room kept between two neighbouring labels, so clipped labels never touch. */
const LABEL_GAP = 8;

/**
 * The app font. Spelled out here (instead of leaning on the Chart.js default) because the tick
 * labels are clipped by measuring them on the canvas - the measuring font has to be the exact font
 * they are drawn with, or the clipping is off.
 */
const FONT_FAMILY = 'Heebo, sans-serif';
const VARIANT_TICK_FONT: Partial<FontSpec> = {size: 12, family: FONT_FAMILY};
const METRIC_TICK_FONT: Partial<FontSpec> = {...VARIANT_TICK_FONT, weight: 500};

const canvasFont = (font: Partial<FontSpec>) => `${font.weight ?? 400} ${font.size}px ${font.family}`;
const VARIANT_FONT = canvasFont(VARIANT_TICK_FONT);
const METRIC_FONT = canvasFont(METRIC_TICK_FONT);

/**
 * Last resort for `--color-primary` when the token can't be read at all - the store slice is empty
 * and the live DOM read came back blank (unit tests, or before the theme stylesheet is applied).
 * Same approach as `graph-base`'s THEME_COLOR_FALLBACKS.
 */
const PRIMARY_FALLBACK = {light: '#4d66ff', dark: '#a1c9ff'};

/**
 * Clips one category label to the room its own tick owns.
 *
 * Chart.js has no notion of label width: with `autoSkip: false` every label is drawn at full
 * length, so long variant or metric names simply overlap their neighbours - which is why this is
 * done by hand. `slots` is how many category slots the label may span (1 for a variant, the width
 * of the run for a metric name), and the text is shortened - character by character, measured with
 * the canvas' own text metrics - until it fits, with an ellipsis marking the cut.
 */
const clipLabel = (scale: Scale, label: string, slots: number, tickCount: number, font: string): string => {
  if (!label) {
    return '';
  }
  const budget = slots * (scale.width / Math.max(tickCount, 1)) - LABEL_GAP;
  const ctx = scale.ctx;
  ctx.save();
  ctx.font = font;
  try {
    if (ctx.measureText(label).width <= budget) {
      return label;
    }
    let end = label.length - 1;
    while (end > 1 && ctx.measureText(`${label.slice(0, end)}…`).width > budget) {
      end--;
    }
    return `${label.slice(0, end)}…`;
  } finally {
    ctx.restore();
  }
};

@Component({
  selector: 'sm-compare-metric-values-chart',
  templateUrl: './compare-metric-values-chart.component.html',
  styleUrls: ['./compare-metric-values-chart.component.scss'],
  host: {
    '[class.show]': 'visible()',
    '[class.empty]': '!hasData()'
  },
  imports: [BaseChartDirective],
  providers: [chartProviders]
})
export class CompareMetricValuesChartComponent {
  private store = inject(Store);

  protected readonly barChartType: ChartType = 'bar';
  private darkTheme = this.store.selectSignal(selectDarkTheme);
  private storeThemeColors = this.store.selectSignal(selectThemeColors);
  /** The compare header's "Show graph" toggle. */
  private shown = this.store.selectSignal(selectShowMetricValuesChart);
  /** The rows the scalars table currently shows - it republishes them on every change. */
  private data = this.store.selectSignal(selectMetricValuesChartData);

  /**
   * `--color-primary` - the same token the table's `.metrics-column` paints its metric names with.
   * Chart.js writes to a canvas and can't consume `var(--color-…)`, so the value is taken from the
   * resolved theme colors in the store (re-dispatched on every theme change), with a live DOM read
   * as a fallback.
   */
  private metricLabelColor = computed(() => {
    const colors = this.storeThemeColors() ?? getAllThemeColors();
    return colors?.primary?.trim() || PRIMARY_FALLBACK[this.darkTheme() ? 'dark' : 'light'];
  });

  /** Tasks that have something to draw - a task with no numeric value would only steal bar width. */
  private tasks = computed(() => {
    const data = this.data();
    return data?.tasks.filter(task => data.groups.some(group => Number.isFinite(group.values[task.id]))) ?? [];
  });

  /** One group per table row, minus the rows where no task has a number (strings, missing values). */
  private groups = computed(() => {
    const tasks = this.tasks();
    return this.data()?.groups.filter(group => tasks.some(task => Number.isFinite(group.values[task.id]))) ?? [];
  });

  /**
   * Whether there is anything to draw. Kept apart from `visible` so the canvas stays in the DOM
   * while the box animates shut - `@if` would rip it out on the first frame of the collapse.
   */
  protected hasData = computed(() => this.groups().length > 0);
  protected visible = computed(() => this.shown() && this.hasData());

  /**
   * The metric name axis: one label per group, carrying the metric name in the middle of each run of
   * groups that share it, so a metric spanning several variants gets a single centered label, plus
   * the number of group slots that label may span before it would run into the neighbouring metric.
   * A run of an even number of groups has no exact middle tick, so its label sits half a slot off
   * centre and only gets the smaller of the two sides, doubled.
   */
  private metricAxis = computed(() => {
    const groups = this.groups();
    const labels = groups.map(() => '');
    const slots = groups.map(() => 0);
    let start = 0;
    // `end` is exclusive - the index of the first group of the next metric.
    const closeRun = (end: number) => {
      const middle = Math.floor((start + end - 1) / 2);
      labels[middle] = groups[start].metric;
      slots[middle] = 2 * Math.min(middle + 0.5 - start, end - middle - 0.5);
      start = end;
    };
    groups.forEach((group, index) => {
      if (index > 0 && group.metric !== groups[index - 1].metric) {
        closeRun(index);
      }
    });
    if (groups.length) {
      closeRun(groups.length);
    }
    return {labels, slots};
  });

  /** Group indices that open a new metric - a grid line is drawn at the boundary before each. */
  private metricBoundaries = computed(() => {
    const groups = this.groups();
    return new Set(groups.reduce<number[]>((acc, group, index) =>
      index > 0 && group.metric !== groups[index - 1].metric ? [...acc, index] : acc, []));
  });

  protected chartWidth = computed(() =>
    this.groups().length * Math.max(MIN_GROUP_WIDTH, this.tasks().length * BAR_WIDTH) + AXIS_GUTTER);

  protected chartData = computed<ChartData<'bar'>>(() => {
    const colors = this.data()?.colors ?? {};
    const groups = this.groups();
    return {
      labels: groups.map(group => group.variant),
      datasets: this.tasks().map(task => ({
        label: task.name,
        data: groups.map(group => Number.isFinite(group.values[task.id]) ? group.values[task.id] : null),
        backgroundColor: colors[task.id],
        hoverBackgroundColor: colors[task.id],
        borderRadius: 2,
        maxBarThickness: 32
      }))
    };
  });

  protected chartOptions = computed<ChartOptions<'bar'>>(() => {
    const dark = this.darkTheme();
    const tickColor = dark ? '#c1cdf3' : undefined;
    const gridColor = dark ? '#39405f' : 'rgba(0, 0, 0, 0.1)';
    const groups = this.groups();
    const boundaries = this.metricBoundaries();
    const metricAxis = this.metricAxis();
    return {
      responsive: true,
      maintainAspectRatio: false,
      animation: {duration: 0},
      layout: {padding: {top: 8, right: 8}},
      interaction: {mode: 'index', intersect: false},
      scales: {
        x: {
          offset: true,
          ticks: {
            autoSkip: false,
            maxRotation: 0,
            minRotation: 0,
            font: VARIANT_TICK_FONT,
            ...(tickColor && {color: tickColor}),
            // A variant label gets its own slot only - the full name is in the tooltip.
            callback(_value: string | number, index: number, ticks: Tick[]) {
              return clipLabel(this, groups[index]?.variant, 1, ticks.length, VARIANT_FONT);
            }
          },
          grid: {display: false},
          border: {...(gridColor && {color: gridColor})}
        },
        // Second category axis under the variants, holding the metric each run of variants belongs
        // to. No dataset points at it - it only renders its labels and the metric separators.
        x2: {
          type: 'category',
          axis: 'x',
          position: 'bottom',
          offset: true,
          labels: metricAxis.labels,
          ticks: {
            autoSkip: false,
            maxRotation: 0,
            minRotation: 0,
            font: METRIC_TICK_FONT,
            color: this.metricLabelColor(),
            callback(_value: string | number, index: number, ticks: Tick[]) {
              return clipLabel(this, metricAxis.labels[index], metricAxis.slots[index], ticks.length, METRIC_FONT);
            }
          },
          grid: {
            tickLength: 0,
            color: context => boundaries.has(context.index) ? gridColor : 'transparent'
          },
          border: {display: false}
        },
        y: {
          beginAtZero: true,
          title: {
            display: !!this.data()?.valueName,
            text: this.data()?.valueName,
            ...(tickColor && {color: tickColor})
          },
          ticks: {count: 5, ...(tickColor && {color: tickColor})},
          grid: {...(gridColor && {color: gridColor})},
          border: {display: false}
        }
      },
      plugins: {
        // Bottom position puts the task legend under both x axes, i.e. below the metric names.
        legend: {
          position: 'bottom',
          labels: {
            usePointStyle: true,
            pointStyle: 'circle',
            boxWidth: 8,
            boxHeight: 8,
            padding: 16,
            font: {weight: 'normal', size: 12, family: FONT_FAMILY},
            ...(dark && {color: '#dce0ee'})
          }
        },
        tooltip: {
          bodyFont: {weight: 'normal', size: 12, family: FONT_FAMILY},
          usePointStyle: true,
          boxWidth: 6,
          // Chart.js draws no outline unless a width is set - the color alone is a no-op. The
          // outline has to contrast with the light page behind it as well as with the dark tooltip
          // box, so it keeps the same periwinkle in both themes.
          borderWidth: 1,
          borderColor: '#8492c2',
          callbacks: {
            title: (items: TooltipItem<'bar'>[]) => {
              const group = groups[items[0]?.dataIndex];
              return group ? `${group.metric} / ${group.variant}` : '';
            },
            label: (item: TooltipItem<'bar'>) => ` ${item.dataset.label}: ${item.formattedValue}`
          },
          ...(dark && {backgroundColor: 'black', bodyColor: '#c3cdf0'})
        }
      }
    };
  });
}
