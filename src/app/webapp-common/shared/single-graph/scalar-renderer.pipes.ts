import {Pipe, PipeTransform} from '@angular/core';
import {ExtFrame} from './graph-base';
import {isScalarFrameType, USE_CHARTJS_FOR_SCALARS} from './scalar-renderer.flag';

/** True when the frame is a scalar chart and should be drawn by `sm-scalar-graph`. */
@Pipe({name: 'useScalarRenderer'})
export class UseScalarRendererPipe implements PipeTransform {
  transform(frame: ExtFrame): boolean {
    return USE_CHARTJS_FOR_SCALARS && isScalarFrameType(frame?.layout?.type);
  }
}

/**
 * Gates rendering on the backing library being available. Chart.js is bundled, so scalars must not
 * wait for the lazily loaded Plotly bundle.
 */
@Pipe({name: 'rendererReady'})
export class RendererReadyPipe implements PipeTransform {
  transform(frame: ExtFrame, plotlyReady: boolean): boolean {
    return (USE_CHARTJS_FOR_SCALARS && isScalarFrameType(frame?.layout?.type)) || !!plotlyReady;
  }
}
