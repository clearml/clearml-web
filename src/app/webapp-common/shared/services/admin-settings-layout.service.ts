import {effect, inject, Injectable, signal} from '@angular/core';
import {BreakpointObserver} from '@angular/cdk/layout';
import {toSignal} from '@angular/core/rxjs-interop';
import {map} from 'rxjs/operators';

@Injectable({
  providedIn: 'root'
})
export class AdminSettingsLayoutService {
  private breakpointObserver = inject(BreakpointObserver);

  readonly navOpened = signal(true);
  readonly isSmallScreen = toSignal(
    this.breakpointObserver.observe('(max-width: 959px)').pipe(map(state => state.matches)),
    {initialValue: false}
  );

  constructor() {
    effect(() => {
      this.navOpened.set(!this.isSmallScreen());
    });
  }

  toggleNav() {
    this.navOpened.update(opened => !opened);
  }

  setOpened(opened: boolean) {
    this.navOpened.set(opened);
  }
}
