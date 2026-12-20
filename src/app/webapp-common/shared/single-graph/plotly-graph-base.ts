import {Subscription} from 'rxjs';
import {Component} from '@angular/core';
import plotly from 'plotly.js';
import {TinyColor} from '@ctrl/tinycolor';
import {BinaryArray, ExtData, GraphBaseComponent} from './graph-base';

// Re-exported so existing `plotly-graph-base` imports keep working now that the definitions
// live in `graph-base`.
export {
  GraphBaseComponent
} from './graph-base';
export type {
  VisibleExtFrame,
  ExtFrame,
  ExtLegend,
  ExtLayout,
  BinaryArray,
  ExtData,
  ChartPreferences
} from './graph-base';

@Component({
  selector: 'sm-base-plotly-graph',
  template: ''
})
export abstract class PlotlyGraphBaseComponent extends GraphBaseComponent {

  protected plotlyElement: plotly.PlotlyHTMLElement;
  protected colorSub: Subscription;

  protected constructor() {
    super();
  }

  public _reColorTrace(trace: ExtData, newColor: number[]): void {
    if (Array.isArray(trace.line?.color) || Array.isArray(trace.marker?.color)) {
      return;
    }
    const baseColor = new TinyColor({r: newColor[0], g: newColor[1], b: newColor[2]});
    let colorString: string;
    if (!this.showOriginals()) {
      colorString = baseColor.setAlpha(this.isSmooth && trace.type !== 'bar' ? 0 : 1).toRgbString();
    } else if (this.isSmooth && trace.type !== 'bar') {
      const hslColor = baseColor.toHsl();
      hslColor.l = (this.isSmooth && !trace.isSmoothed) ? (this.isDarkTheme() ? hslColor.l < 0.20 ? hslColor.l : 20 : hslColor.l > 0.8 ? hslColor.l : 80) : 0;
      colorString = new TinyColor(hslColor).toRgbString();
    } else {
      colorString = baseColor.toRgbString();
    }
    if (trace.marker && !(trace.marker.color as BinaryArray)?.bdata) {
      trace.marker.color = colorString;
      if (trace.marker.line) {
        trace.marker.line.color = colorString;
      }
    }
    if (trace.line) {
      trace.line.color = colorString;
    } else {
      // Guess that a graph without a lne or a marker should have a line, may cause havoc
      trace.line = {};
      trace.line.color = colorString;
    }
  }

  public _getTraceColor(trace: ExtData): string {
    if (trace.line) {
      return trace.line.color as string;
    }
    if (trace.marker) {
      return trace.marker.color as string;
    }
    return '';
  }

  override ngOnDestroy(): void {
    super.ngOnDestroy();
    this.colorSub?.unsubscribe();
  }

}
