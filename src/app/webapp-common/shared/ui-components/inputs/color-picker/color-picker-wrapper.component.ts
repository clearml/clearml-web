import {
  Component, computed,
  effect,
  inject,
  signal, untracked,
  viewChild
} from '@angular/core';
import {Store} from '@ngrx/store';
import {colorPickerHeight, colorPickerWidth, selectColorPickerProps} from '@common/shared/ui-components/directives/choose-color/choose-color.reducer';
import {ColorHashService} from '@common/shared/services/color-hash/color-hash.service';
import {TinyColor} from '@ctrl/tinycolor';
import {ColorPickerDirective} from 'ngx-color-picker';
import {closeColorPicker} from '@common/shared/ui-components/directives/choose-color/choose-color.actions';
import {MatButton} from '@angular/material/button';
import {presetColors} from './color-picker.consts';

// Re-exported for existing importers; prefer importing from color-picker.consts
export {presetColors, presetColorsDark} from './color-picker.consts';

@Component({
  selector: 'sm-color-picker-wrapper',
  templateUrl: './color-picker-wrapper.component.html',
  styleUrls: ['./color-picker-wrapper.component.scss'],
  imports: [
    ColorPickerDirective,
    MatButton
  ]
})
export class ColorPickerWrapperComponent {
  private store = inject(Store);
  private colorHashService = inject(ColorHashService);

  protected readonly presetColors = presetColors;
  protected readonly alphaPresetColors = [...presetColors, 'rgba(0,0,0,0)'];

  protected picker = viewChild(ColorPickerDirective);
  public props = this.store.selectSignal(selectColorPickerProps);
  protected state = computed(() => ({
    props: {
      ...this.props(),
      left: this.props()?.left + colorPickerWidth >= (window.innerWidth || document.documentElement.clientWidth) ?
        Math.max(this.props()?.left - colorPickerWidth, 15) : this.props()?.left,
      top: this.props()?.top + colorPickerHeight >= (window.innerHeight || document.documentElement.clientHeight) ?
        Math.max(this.props()?.top - colorPickerHeight, 15) : this.props()?.top,
    },
    picker: this.picker(),
    color: signal(this.props()?.defaultColor)
  }));

  constructor() {
    effect(() => {
      if (this.props() && this.picker()) {
        this.picker().openDialog();
      }
    });

    effect(() => {
      const color = this.state().color();
      untracked(() => {
        if (this.props()) {
          const {r, g, b, a} = new TinyColor(color).toRgb();
          const rgb = [r, g, b, (this.state().props.alpha && a === 1) ? 0.99999 : a];
          this.colorHashService.setTempColorForString(this.props().cacheKey, rgb, this.state().props.alpha);
        }
      });
    });
  }

  closeColorPicker() {
    this.store.dispatch(closeColorPicker());
    this.picker().closeDialog();
  }

  selectColor() {
    this.colorHashService.saveTempColor()
    this.closeColorPicker();
  }
}
