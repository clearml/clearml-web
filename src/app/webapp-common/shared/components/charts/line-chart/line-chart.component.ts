import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import {humanizeUsage} from '@common/shared/utils/time-util';
import {BaseChartDirective} from 'ng2-charts';
import {chartProviders} from '@common/shared/components/charts/chart-providers';
import {MatProgressSpinnerModule} from '@angular/material/progress-spinner';
import {
  Chart,
  ChartData,
  ChartDataset,
  ChartOptions,
  ChartType,
  Plugin,
  TimeUnit,
  TooltipItem,
  TooltipLabelStyle,
  TooltipModel
} from 'chart.js';
import 'chartjs-adapter-date-fns';
import {fileSizeConfigCount} from '@common/shared/pipes/filesize.pipe';
import {filesize} from 'filesize';
import {Store} from '@ngrx/store';
import {selectDarkTheme} from '@common/core/reducers/view.reducer';
import {
  CURSOR_TOOLTIP_OFFSET,
  registerCursorTooltipPositioner
} from '@common/shared/utils/chart-cursor-tooltip';

registerCursorTooltipPositioner();

declare module 'chart.js' {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface PluginOptionsByType<TType extends ChartType> {
    hoverLine?: {
      color?: string;
      dash?: [number, number];
      width?: number;
      drawY?: boolean;
    };
  }
}

export interface Topic {
  topicID: string;
  topicName: string;
  topic: number;
  secondAxis?: boolean;
  dashed?: boolean;
  /** `tooltipValue` replaces the point's formatted value in the tooltip, for a line whose drawn value is not what a hover should read */
  dates: { value: number; date: string; originalDate?: number; tooltipValue?: string}[];
  fillBackground?: string;
  order?: number;
  hideFromChart?: boolean;
}

interface DataPoint extends TooltipItem<'line'> {
  color: TooltipLabelStyle;
  striped?: boolean;
}

@Component({
  selector: 'sm-line-chart',
  templateUrl: './line-chart.component.html',
  styleUrls: ['./line-chart.component.scss'],
  imports: [BaseChartDirective, MatProgressSpinnerModule],
  providers: [chartProviders],
})
export class LineChartComponent {
  lineChartPlugins: Plugin<'line'>[] = [{
    id: 'hoverLine',
    afterDatasetsDraw: (chart, _, opts) => {
      const {
        ctx,
        tooltip,
        chartArea: {top, bottom},
      } = chart;

      // The tooltip itself follows the pointer (see the `cursor` positioner), so the line is drawn
      // on the hovered sample instead of on `caretX` — it marks the data, the tooltip doesn't.
      const hovered = tooltip?.getActiveElements?.()[0]?.element.x;
      if (tooltip?.opacity && hovered !== undefined) {
        ctx.save();
        ctx.lineWidth = opts.width || 0;
        ctx.setLineDash(opts.dash || []);
        ctx.strokeStyle = opts.color || 'black';

        ctx.beginPath();
        ctx.moveTo(hovered, bottom);
        ctx.lineTo(hovered, top);
        ctx.stroke();
        ctx.closePath();
        ctx.restore();
      }
    },
  },
  ];
  public lineChartType: ChartType = 'line';
  colorScheme = input(['#a4a1fb', '#ff8a15']);
  yTickFormatter = input<(value: number) => string>(val =>
    filesize(val, fileSizeConfigCount)
  );
  /**
   * Optional formatter for the tooltip value. When set it takes over from the `unit`-based
   * `humanizeUsage` default — needed for units the humanizer has no notion of (e.g. money),
   * where humanizing by an empty unit renders a bare number that reads like a token count.
   */
  valueFormatter = input<((value: number) => string) | null>(null);
  yLabel = input<string>();
  /** Title of the right axis, drawn when a topic has `secondAxis` */
  secondAxisLabel = input('Total');
  unit = input<string>();
  hideLegend = input<boolean>();
  hideTooltipTitle = input<boolean>();
  minUnit = input<TimeUnit>('minute');
  showLoadingOverlay = input(false);
  showGrid = input(true);
  showTicks = input(true);
  stacked = input(false);
  /** Legend order relative to the dataset array — defaults to `stacked()` (existing stacked-chart behavior). Set explicitly to keep the legend in the same order as the tooltip/toggle. */
  legendReverse = input<boolean>();
  chartPadding = input<number | {top?: number; bottom?: number; left?: number; right?: number}>(24);
  precision = input(0);
  data = input<Topic[]>();
  tooltipTotalData = input<{date: string; value: number}[] | null>(null);
  animationDuration = computed(() =>
    this.data()?.[0]?.dates?.length > 0 ? 0 : 500
  );
  chartData = computed<ChartData<'line', Topic['dates']>>(() => {
    const topics = this.data();
    if (topics && !(topics?.length > 0)) {
      return null;
    }

    return {
      datasets: topics?.map((topic, index) => this.createDataset(topic, index)) ?? [],
    };
  });
  lineChartOptions = computed(
    () =>
      ({
        animation: {
          duration: this.animationDuration(),
        },
        maintainAspectRatio: false,
        layout: {
          padding: this.chartPadding(),
        },
        elements: {
          line: {
            tension: 0,
          },
        },
        interaction: {
          intersect: false,
          mode: 'nearest',
          axis: 'x',
        },
        scales: {
          x: {
            type: 'time',
            ticks: {
              display: this.showTicks(),
              autoSkip: true,
              autoSkipPadding: 50,
              maxRotation: 0,
              ...(this.darkTheme() && {color: '#c1cdf3'}),
            },
            time: {
              tooltipFormat: this.minUnit() === 'day' ? 'P' : 'P pp',
              minUnit: this.minUnit(),
              displayFormats: {
                month: 'MMM yyyy',
                day: 'dd MMM',
                hour: 'E p',
                minute: 'p',
                second: 'pp',
              },
            },
            border: {
              display: this.showGrid(),
            },
            grid: {
              display: this.showGrid(),
              ...(this.darkTheme() && {color: '#39405f'}),
            },
          },
          y: {
            title: {
              display: !!this.yLabel(),
              text: this.yLabel(),
              ...(this.darkTheme() && {color: '#c1cdf3'}),
            },
            position: 'left',
            stacked: this.stacked() || undefined,
            suggestedMin: 0,
            beginAtZero: true,
            ticks: {
              display: this.showTicks(),
              autoSkip: true,
              count: 5,
              precision:this.precision(),
              ...(this.darkTheme() && {color: '#c1cdf3'}),
              callback: value =>
                typeof value === 'number' ? this.yTickFormatter()(value) : value,
            },
            border: {
              display: this.showGrid(),
            },
            grid: {
              display: this.showGrid(),
              ...(this.darkTheme() && {color: '#39405f'}),
            },
          },
          ...(this.data()?.some(topic => topic.secondAxis) && {y1: {
              type: 'linear',
              display: 'auto',
              position: 'right',
              suggestedMin: 0,
              beginAtZero: true,
              title: {
                display: true,
                color: this.colorScheme()[this.data().findIndex(topic => topic.secondAxis) % this.colorScheme()?.length],
                text: this.secondAxisLabel(),
              },
              ticks: {
                display: this.showTicks(),
                autoSkip: true,
                count: 5,
                precision: 0,
                ...(this.darkTheme() && {color: '#c1cdf3'}),
                callback: value =>
                  typeof value === 'number' ? this.yTickFormatter()(value) : value,
              },
              grid: {
                drawOnChartArea: false,
              },
            }}),
        },

        plugins: {
          legend: {
            display: !this.hideLegend(),
            position: 'bottom',
            reverse: this.legendReverse() ?? this.stacked(),
            labels: {
              ...(this.darkTheme() && {color: '#dce0ee'}),
              font: {weight: 'normal', size: 12},
              padding: 20,
              usePointStyle: true,
              boxWidth: 8,
              boxHeight: 8,
            },
          },
          // Configuration for the custom HTML tooltip
          tooltip: {
            enabled: false, // Disable the built-in tooltip
            external: this.externalTooltipHandler.bind(this), // Register our custom handler
            // Anchor the box to the pointer instead of to the hovered sample, so it doesn't jump
            // vertically as the pointer travels along a jagged series.
            position: 'cursor',
          },
          hoverLine: {
            dash: [6, 6],
            ...(this.darkTheme() && {color: '#8492c2'}),
            width: 1,
          },
        },

        parsing: {
          xAxisKey: 'date',
          yAxisKey: 'value',
        },
      } as ChartOptions<'line'>)
  );
  protected tooltipData = signal<{
    title: string;
    dataPoints?: DataPoint[];
    columns: number;
    position?: { x: number, y: number };
  }>(null);
  private readonly store = inject(Store);
  darkTheme = this.store.selectSignal(selectDarkTheme);
  private chart = viewChild(BaseChartDirective);
  private customTooltip = viewChild<ElementRef<HTMLDivElement>>('chartjsTooltip');

  constructor() {
    effect(() => {
      if (this.data()?.[0]?.dates?.length > 0) {
        window.setTimeout(() => this.update(), 50);
      }
    });
  }

  update() {
    this.chart()?.update(); // Use optional chaining
  }

  private createDataset(topic: Topic, index: number) {
    const reservedColors: Record<string, string> = {};
    const currentChart = this.chart()?.chart; // Use optional chaining
    const newIndex = currentChart?.data.datasets.findIndex(
      dataset => dataset.label === topic.topicName
    );
    reservedColors[topic.topicName] =
      reservedColors[topic.topicName] ??
      this.colorScheme()?.[index % this.colorScheme()?.length];
    return {
      data: topic.dates,
      order: topic.order,
      label: topic.topicName,
      pointRadius: topic.dates?.length < 2 ? 4 : 0,
      pointBorderColor: '#1a1e2c',
      borderWidth: topic.secondAxis ? 2 : 1.4,
      ...(topic.dashed && {borderDash: [15, 5]}),
      lineTension: 0,
      pointBackgroundColor: topic.fillBackground ?? reservedColors[topic.topicName],
      borderColor: topic.fillBackground ?? reservedColors[topic.topicName],
      backgroundColor: topic.fillBackground ?? reservedColors[topic.topicName],
      ...(topic.fillBackground && {
        fill: 'origin',
      }),
      ...(this.stacked() && !topic.dashed && {
        fill: true,
        stack: 'main',
      }),
      yAxisID: topic.secondAxis ? 'y1' : 'y',
      ...(topic.hideFromChart && {hidden: true}),
      ...(newIndex > -1 &&
        currentChart?.data.datasets.length > newIndex && {
          hidden: !currentChart.isDatasetVisible(newIndex),
        }),
      ...(newIndex > -1 &&
        currentChart?.data.datasets.length > newIndex && {
          hidden: !currentChart.isDatasetVisible(newIndex),
        }),
    } as ChartDataset<'line', {date: string; value: number}[]>;
  }

  // Custom Tooltip Handler
  private externalTooltipHandler(context: { chart: Chart; tooltip: TooltipModel<'line'> }) {
    const {chart, tooltip} = context;
    // Hide if no tooltip
    if (tooltip.opacity === 0) {
      this.tooltipData.set(null);
      return;
    }

    // --- Set Content ---
    let title = tooltip.title?.join('\n') || '';
    const totalData = this.tooltipTotalData();
    if (totalData?.length && tooltip.dataPoints?.length) {
      const hoveredDate = (tooltip.dataPoints[0].raw as any).date as string;
      const totalEntry = totalData.find(d => d.date === hoveredDate);
      if (totalEntry != null) {
        const {humanizedValue, humanizedUnit} = humanizeUsage(this.unit(), totalEntry.value);
        title = `${title}   Total: ${humanizedValue} ${humanizedUnit}`.trimEnd();
      }
    }

    // --- Position ---
    // `caretX`/`caretY` are the pointer position (the `cursor` positioner), so the box tracks the
    // mouse. It is measured from its previous render, hence the fallbacks on the first hover.
    const canvasRect = chart.canvas.getBoundingClientRect(); // Get canvas position relative to viewport
    const box = this.customTooltip()?.nativeElement;
    const tooltipWidth = box?.offsetWidth ?? 300;
    const tooltipHeight = box?.offsetHeight ?? tooltip.height;
    const pointerX = canvasRect.left + tooltip.caretX;

    // Default position (relative to viewport, the tooltip being position: fixed)
    let x = pointerX + CURSOR_TOOLTIP_OFFSET;

    // Flip to the left if it goes off-screen to the right
    if (x + tooltipWidth > window.innerWidth) {
      x = pointerX - tooltipWidth - CURSOR_TOOLTIP_OFFSET;
    }

    // Handle case where flipping left makes it go off-screen to the left
    if (x < 0) {
      x = 10; // Add some padding from the left edge
    }

    // Centered on the pointer vertically, kept inside the viewport
    const y = Math.max(
      10,
      Math.min(canvasRect.top + tooltip.caretY - tooltipHeight / 2, window.innerHeight - tooltipHeight - 10)
    );

    this.tooltipData.set({
      title,
      dataPoints: tooltip.dataPoints.map((item, i) => {
        const rawValue = (item.raw as any).value;
        const formatter = this.valueFormatter();
        let formattedValue: string;
        if (formatter) {
          formattedValue = formatter(rawValue);
        } else {
          const humanizedResult = humanizeUsage(this.unit(), rawValue);
          formattedValue = `${humanizedResult.humanizedValue} ${humanizedResult.humanizedUnit}`;
        }
        return {
        ...item, formattedValue: (item.raw as Topic['dates'][number]).tooltipValue ?? formattedValue,
        ...((item.raw as Record<string, any>)['overrideTooltipLabel'] && { overrideTooltipLabel: (item.raw as Record<string, any>)['overrideTooltipLabel']}),
        color: tooltip.labelColors[i],
        striped: item.dataset.borderDash?.length > 0}
      }),
      columns: Math.floor(tooltip.dataPoints.length / 20) + 1,
      position: {x, y}
    });
  }
}
