import {Component, ElementRef, inject, Input, Output} from '@angular/core';
import {EventEmitter} from '@angular/core';
import {DebugSampleEvent, Iteration} from '@common/debug-images/debug-images-types';
import {VirtualGridComponent} from '@common/shared/components/virtual-grid/virtual-grid.component';
import {
  MatExpansionPanel,
  MatExpansionPanelContent,
  MatExpansionPanelHeader,
  MatExpansionPanelTitle
} from '@angular/material/expansion';
import {DebugImageSnippetComponent} from '@common/shared/debug-sample/debug-image-snippet/debug-image-snippet.component';

@Component({
  selector: 'sm-debug-images-view',
  templateUrl: './debug-images-view.component.html',
  styleUrls: ['./debug-images-view.component.scss'],
  imports: [
    VirtualGridComponent,
    MatExpansionPanel,
    MatExpansionPanelTitle,
    MatExpansionPanelHeader,
    MatExpansionPanelContent,
    DebugImageSnippetComponent
  ]
})
export class DebugImagesViewComponent {
  protected ref = inject<ElementRef<HTMLElement>>(ElementRef);

  public trackFrame = (item: DebugSampleEvent) => `${item?.key} ${item?.timestamp}`;

  @Input() experimentId: string;
  @Input() isMergeIterations: boolean;
  @Input() title: string;
  @Input() iterations: Iteration[];
  @Input() isDatasetVersionPreview = false;
  @Output() imageClicked = new EventEmitter();
  @Output() refreshClicked = new EventEmitter();
  @Output() createEmbedCode = new EventEmitter<{metrics?: string[]; variants?: string[]; domRect: {x: number; y: number}}>();
  @Output() urlError = new EventEmitter<{ frame: DebugSampleEvent; experimentId: string }>();

  public imageUrlError(data: { frame: DebugSampleEvent; experimentId: string }) {
    this.urlError.emit(data);
  }
}
