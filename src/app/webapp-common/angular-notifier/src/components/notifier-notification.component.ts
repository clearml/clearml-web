import {afterNextRender, Component, computed, ElementRef, inject, input, output, Renderer2, signal} from '@angular/core';

import {NotifierAnimationData} from '../models/notifier-animation.model';
import {NotifierAnimationService} from '../services/notifier-animation.service';
import {NotifierConfig} from '../models/notifier-config.model';
import {NotifierNotification} from '../models/notifier-notification.model';
import {NotifierService} from '../services/notifier.service';
import {NotifierTimerService} from '../services/notifier-timer.service';
import {NgTemplateOutlet} from '@angular/common';
import {MatIcon} from '@angular/material/icon';
import {MatIconButton} from '@angular/material/button';
import {Action} from '@ngrx/store';

/**
 * A labelled action link rendered inside a toast (e.g. an "Undo" link). Clicking it
 * dispatches its NgRx `actions`, which are collected into `actionsClicked` and emitted
 * to the notification's observer for the layout effect to dispatch.
 */
export interface NotifierUserAction {
  name: string;
  actions: Action[];
}

/**
 * Notifier notification component
 * -------------------------------
 * This component is responsible for actually displaying the notification on screen. In addition, it's able to show and hide this
 * notification, in particular to animate this notification in and out, as well as shift (move) this notification vertically around.
 * Furthermore, the notification component handles all interactions the user has with this notification / component, such as clicks and
 * mouse movements.
 *
 * Rendering note: static presentation (type/theme classes, screen-edge offsets, the countdown
 * timer bar) is driven by host/template bindings. The show / hide / shift transforms stay
 * imperative because they are performed via the Web Animations API (`element.animate`), which
 * template bindings cannot express.
 */
@Component({
  host: {
    '(click)': 'onNotificationClick()',
    '(mouseout)': 'onNotificationMouseout()',
    '(mouseover)': 'onNotificationMouseover()',
    'class': 'notifier__notification',
    '[class]': 'hostClasses()',
    '[style.left]': 'hostLeft',
    '[style.right]': 'hostRight',
    '[style.top]': 'hostTop',
    '[style.bottom]': 'hostBottom',
  },
  providers: [
    // We provide the timer to the component's local injector, so that every notification components gets its own
    // instance of the timer service, thus running their timers independently from each other
    NotifierTimerService
  ],
  selector: 'notifier-notification',
  templateUrl: './notifier-notification.component.html',
  imports: [
    NgTemplateOutlet,
    MatIcon,
    MatIconButton,
  ]
})
export class NotifierNotificationComponent {

  icons = {
    'info': 'al-ico-info-circle',
    'success': 'al-ico-success',
    'warn': 'al-ico-alert',
    'error': 'al-ico-dialog-x'
  }

  /**
   * Input: Notification object, contains all details necessary to construct the notification
   */
  public readonly notification = input.required<NotifierNotification>();

  /**
   * Output: Ready event, handles the initialization success by emitting a reference to this notification component
   */
  public readonly ready = output<NotifierNotificationComponent>();

  /**
   * Output: Dismiss event, handles the click on the dismiss button by emitting the notification ID of this notification component
   */
  public readonly dismiss = output<string>();

  private readonly renderer = inject(Renderer2);
  private readonly timerService = inject(NotifierTimerService);
  private readonly animationService = inject(NotifierAnimationService);

  /**
   * Notifier configuration
   */
  public readonly config: NotifierConfig = inject(NotifierService).getConfig();

  /**
   * Native element reference, used for manipulating DOM properties
   */
  private readonly element: HTMLElement = inject(ElementRef).nativeElement;

  /**
   * Type + theme classes applied to the host element.
   */
  protected readonly hostClasses = computed(() =>
    `notifier__notification--${this.notification().type} notifier__notification--${this.config.theme}`);

  // Static screen-edge offsets (from config); null means "leave unset".
  protected readonly hostLeft = this.config.position.horizontal.position === 'left'
    ? `${this.config.position.horizontal.distance}px`
    : (this.config.position.horizontal.position === 'middle' ? '50%' : null);
  protected readonly hostRight = this.config.position.horizontal.position === 'right'
    ? `${this.config.position.horizontal.distance}px` : null;
  protected readonly hostTop = this.config.position.vertical.position === 'top'
    ? `${this.config.position.vertical.distance}px` : null;
  protected readonly hostBottom = this.config.position.vertical.position !== 'top'
    ? `${this.config.position.vertical.distance}px` : null;

  /**
   * Countdown timer bar duration (ms), derived reactively from the config / per-notification
   * auto-hide value. Null when the notification does not auto-hide, which also hides the bar
   * (see the template binding). Running/paused mirror the auto-hide timer.
   */
  protected readonly autoHideDurationMs = computed<number | null>(() => {
    const autoHide = this.getAutoHide(this.config.behaviour, this.notification().type);
    return this.shouldAutoHide(autoHide) ? autoHide as number : null;
  });
  protected readonly timerBarRunning = signal(false);
  protected readonly timerBarPaused = signal(false);

  /**
   * Current notification height, calculated and cached here (#perfmatters)
   */
  private elementHeight: number;

  /**
   * Current notification width, calculated and cached here (#perfmatters)
   */
  private elementWidth: number;

  /**
   * Current notification shift, calculated and cached here (#perfmatters)
   */
  private elementShift = 0;
  public actionsClicked: Action[] = [];

  constructor() {
    // Deferred to after the first render (replaces the former ngAfterViewInit hook): the
    // view must exist for the middle-centering transform and for the element measurements
    // to be accurate before we hand this component to the container via `ready`.
    afterNextRender(() => {
      this.positionMiddle();
      this.elementHeight = this.element.offsetHeight;
      this.elementWidth = this.element.offsetWidth;
      this.ready.emit(this);
    });
  }

  /**
   * Get the notifier config
   *
   * @returns Notifier configuration
   */
  public getConfig(): NotifierConfig {
    return this.config;
  }

  /**
   * Get notification element height (in px)
   *
   * @returns Notification element height (in px)
   */
  public getHeight(): number {
    return this.elementHeight;
  }

  /**
   * Get notification element width (in px)
   *
   * @returns Notification element height (in px)
   */
  public getWidth(): number {
    return this.elementWidth;
  }

  /**
   * Get notification shift offset (in px)
   *
   * @returns Notification element shift offset (in px)
   */
  public getShift(): number {
    return this.elementShift;
  }

  /**
   * Show (animate in) this notification
   *
   * @returns Promise, resolved when done
   */
  public show(): Promise<undefined> {
    return new Promise<undefined>((resolve: (value: PromiseLike<undefined>) => void) => {

      // Are animations enabled?
      if (this.config.animations.enabled && this.config.animations.show.speed > 0) {

        // Get animation data
        const animationData: NotifierAnimationData = this.animationService.getAnimationData('show', this.notification());

        // Set initial styles (styles before animation), prevents quick flicker when animation starts
        const animatedProperties: string[] = Object.keys(animationData.keyframes[0]);
        for (let i: number = animatedProperties.length - 1; i >= 0; i--) {
          this.renderer.setStyle(this.element, animatedProperties[i],
            animationData.keyframes[0][animatedProperties[i]]);
        }

        // Animate notification in
        this.renderer.setStyle(this.element, 'visibility', 'visible');
        const animation: Animation = this.element.animate(animationData.keyframes, animationData.options);
        animation.onfinish = () => {
          this.startAutoHideTimer();
          resolve(null); // Done
        };

      } else {

        // Show notification
        this.renderer.setStyle(this.element, 'visibility', 'visible');
        this.startAutoHideTimer();
        resolve(null); // Done

      }

    });

  }

  /**
   * Hide (animate out) this notification
   *
   * @returns Promise, resolved when done
   */
  public hide(): Promise<undefined> {
    return new Promise<undefined>((resolve: (value: PromiseLike<undefined>) => void) => {

      // Stop the underlying auto-hide timer, but keep the countdown bar in its current
      // (depleted) visual state. Clearing timerBarRunning here would drop the `--running`
      // class and, with it, the CSS animation — reverting the bar to its base
      // `transform: scaleX(1)` and briefly snapping it back to full while the toast
      // animates out (DAG-20005).
      this.timerService.stop();

      this.notification().observer.next(this.actionsClicked);
      this.notification().observer.complete();
      // Are animations enabled?
      if (this.config.animations.enabled && this.config.animations.hide.speed > 0) {
        const animationData: NotifierAnimationData = this.animationService.getAnimationData('hide', this.notification());
        const animation: Animation = this.element.animate(animationData.keyframes, animationData.options);
        animation.onfinish = () => {
          resolve(null); // Done
        };
      } else {
        resolve(null); // Done
      }

    });
  }

  /**
   * Shift (move) this notification
   *
   * @param   distance         Distance to shift (in px)
   * @param   shiftToMakePlace Flag, defining in which direction to shift
   * @returns Promise, resolved when done
   */
  public shift(distance: number, shiftToMakePlace: boolean): Promise<undefined> {
    return new Promise<undefined>((resolve: (value: PromiseLike<undefined>) => void) => {

      // Calculate new position (position after the shift)
      let newElementShift: number;
      if ((this.config.position.vertical.position === 'top' && shiftToMakePlace)
        || (this.config.position.vertical.position === 'bottom' && !shiftToMakePlace)) {
        newElementShift = this.elementShift + distance + this.config.position.vertical.gap;
      } else {
        newElementShift = this.elementShift - distance - this.config.position.vertical.gap;
      }
      const horizontalPosition: string = this.config.position.horizontal.position === 'middle' ? '-50%' : '0';

      // Are animations enabled?
      if (this.config.animations.enabled && this.config.animations.shift.speed > 0) {
        const animationData: NotifierAnimationData = { // TODO: Extract into animation service
          keyframes: [
            {
              transform: `translate3d( ${horizontalPosition}, ${this.elementShift}px, 0 )`
            },
            {
              transform: `translate3d( ${horizontalPosition}, ${newElementShift}px, 0 )`
            }
          ],
          options: {
            duration: this.config.animations.shift.speed,
            easing: this.config.animations.shift.easing,
            fill: 'forwards'
          }
        };
        this.elementShift = newElementShift;
        const animation: Animation = this.element.animate(animationData.keyframes, animationData.options);
        animation.onfinish = () => {
          resolve(null); // Done
        };

      } else {
        this.renderer.setStyle(this.element, 'transform', `translate3d( ${horizontalPosition}, ${newElementShift}px, 0 )`);
        this.elementShift = newElementShift;
        resolve(null); // Done
      }

    });

  }

  public onActionClick(userAction: NotifierUserAction): void {
    this.actionsClicked.push(...userAction.actions);
    this.onClickDismiss();
  }

  /**
   * Handle click on dismiss button
   */
  public onClickDismiss(): void {
    this.dismiss.emit(this.notification().id);
  }

  /**
   * Handle mouseover over notification area
   */
  public onNotificationMouseover(): void {
    if (this.config.behaviour.onMouseover === 'pauseAutoHide') {
      this.pauseAutoHideTimer();
    } else if (this.config.behaviour.onMouseover === 'resetAutoHide') {
      this.stopAutoHideTimer();
    }
  }

  /**
   * Handle mouseout from notification area
   */
  public onNotificationMouseout(): void {
    if (this.config.behaviour.onMouseover === 'pauseAutoHide') {
      this.continueAutoHideTimer();
    } else if (this.config.behaviour.onMouseover === 'resetAutoHide') {
      this.startAutoHideTimer();
    }
  }

  /**
   * Handle click on notification area
   */
  public onNotificationClick(): void {
    if (this.config.behaviour.onClick === 'hide') {
      this.onClickDismiss();
    }
  }

  /**
   * Get auto hide value, return simple values (e.g. boolean, number),
   * or extract the value if autoHide is an object, defaulting to the default
   * key or false.
   */
  private getAutoHide(behaviour: NotifierConfig['behaviour'], type: string) {
    // A per-notification override wins over the global per-type behaviour.
    if (this.notification().autoHide !== undefined) {
      return this.notification().autoHide;
    }
    if (typeof (behaviour.autoHide) === 'object') {
      return behaviour.autoHide[type] !== undefined ?
        behaviour.autoHide[type] :
        behaviour.autoHide.default ?
          behaviour.autoHide.default :
          false;
    }
    return behaviour.autoHide;
  }

  private shouldAutoHide(autoHide: number | false): boolean {
    return autoHide !== false && autoHide > 0;
  }

  /**
   * Start the auto hide timer (if enabled)
   */
  private startAutoHideTimer(): void {
    const autoHide = this.getAutoHide(this.config.behaviour, this.notification().type);
    if (this.shouldAutoHide(autoHide)) {
      this.timerService.start(autoHide as number).then(() => {
        this.onClickDismiss();
      });
      this.timerBarPaused.set(false);
      this.timerBarRunning.set(true);
    }
  }

  /**
   * Pause the auto hide timer (if enabled)
   */
  private pauseAutoHideTimer(): void {
    const autoHide = this.getAutoHide(this.config.behaviour, this.notification().type);
    if (this.shouldAutoHide(autoHide)) {
      this.timerService.pause();
      this.timerBarPaused.set(true);
    }
  }

  /**
   * Continue the auto hide timer (if enabled)
   */
  private continueAutoHideTimer(): void {
    const autoHide = this.getAutoHide(this.config.behaviour, this.notification().type);
    if (this.shouldAutoHide(autoHide)) {
      this.timerService.continue();
      this.timerBarPaused.set(false);
    }
  }

  /**
   * Stop the auto hide timer (if enabled)
   */
  private stopAutoHideTimer(): void {
    const autoHide = this.getAutoHide(this.config.behaviour, this.notification().type);
    if (this.shouldAutoHide(autoHide)) {
      this.timerService.stop();
      this.timerBarRunning.set(false);
    }
  }

  /**
   * Horizontal 'middle' needs a transform to self-center; it's animation-coupled so it
   * stays imperative. Other offsets (left/right/top/bottom) are host style bindings.
   *
   * (The countdown bar is armed reactively via the `autoHideDurationMs` computed above.)
   */
  private positionMiddle(): void {
    if (this.config.position.horizontal.position === 'middle') {
      // Let's get the GPU handle some work as well (#perfmatters)
      this.renderer.setStyle(this.element, 'transform', 'translate3d( -50%, 0, 0 )');
    }
  }

}
