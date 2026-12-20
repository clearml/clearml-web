import {Component, inject, Signal} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {MatListOption, MatSelectionList} from '@angular/material/list';
import {DialogTemplateComponent} from '../../shared/ui-components/overlay/dialog-template/dialog-template.component';
import {MAT_DIALOG_DATA, MatDialogRef} from '@angular/material/dialog';
import {NgOptimizedImage} from '@angular/common';

export interface AppearanceDialogData {
  userTheme: Signal<'light' | 'dark' | 'system'>;
  imgBasePath: string;
}

interface Theme {
  value: 'light' | 'dark' | 'system';
  name: string;
}

@Component({
  selector: 'sm-appearance',
  templateUrl: './appearance.component.html',
  styleUrls: ['./appearance.component.scss'],
  imports: [
    DialogTemplateComponent,
    NgOptimizedImage,
    MatSelectionList,
    MatListOption,
    FormsModule,
  ]
})
export class AppearanceComponent {
  protected dialog = inject(MatDialogRef)
  protected data: AppearanceDialogData = inject(MAT_DIALOG_DATA);

  protected readonly themes: Theme[] = [
    {value: 'light', name: 'Light'},
    {value: 'dark', name: 'Dark'},
    {value: 'system', name: 'System'},
  ];
}
