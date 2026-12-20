import {vi} from 'vitest';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {Subject} from 'rxjs';
import {NotifierNotificationComponent} from './notifier-notification.component';
import {NotifierNotification} from '../models/notifier-notification.model';
import {provideNotifier} from '../provide-notifier';

// Behaviour of a single toast: type styling, the countdown bar, auto-hide (global default,
// per-message override and the sticky error case), hover pause/resume, action links and dismiss.
//
// These live here rather than in an e2e spec on purpose. The notifier is a low-level shared
// component with no page of its own, so driving it from a browser test meant reaching into the
// running app's store through Angular's dev-mode debug API (window.ng) — a debug hook that does
// not exist in the shipped build. Everything the toast does is component logic, so it belongs in
// a unit test where the notification can simply be handed in as an input.

/** The real app config (see app.config.ts) — errors stay until dismissed, the rest hide after 5s. */
const provideAppNotifier = () => provideNotifier({
  theme: 'material',
  behaviour: {autoHide: {default: 5000, error: false}},
  position: {
    vertical: {position: 'top', distance: 12, gap: 10},
    horizontal: {position: 'right', distance: 12}
  },
  // The show/hide/shift transforms go through element.animate (Web Animations API), which the
  // unit DOM does not implement; disabling them keeps show()/hide() synchronous.
  animations: {enabled: false}
});

const notification = (options: Partial<NotifierNotification> = {}): NotifierNotification =>
  new NotifierNotification({
    id: 'n1',
    type: 'success',
    message: 'Operation completed successfully',
    ...options
  } as NotifierNotification) as NotifierNotification &
    { observer: Subject<unknown[]> };

describe('NotifierNotificationComponent', () => {
  let fixture: ComponentFixture<NotifierNotificationComponent>;
  let component: NotifierNotificationComponent;
  let observer: Subject<unknown[]>;
  let dismissed: string[];

  const render = (options: Partial<NotifierNotification> = {}) => {
    observer = new Subject<unknown[]>();
    const model = notification(options);
    model.observer = observer;
    fixture = TestBed.createComponent(NotifierNotificationComponent);
    component = fixture.componentInstance;
    dismissed = [];
    component.dismiss.subscribe(id => dismissed.push(id));
    fixture.componentRef.setInput('notification', model);
    fixture.detectChanges();
    return model;
  };

  const timerBar = () => fixture.nativeElement.querySelector('.notifier__timer-bar') as HTMLElement | null;
  const dismissButton = () =>
    fixture.nativeElement.querySelector('.notifier__notification-button button') as HTMLElement | null;
  const hostClasses = () => (fixture.nativeElement as HTMLElement).className;

  beforeEach(async () => {
    vi.useFakeTimers();
    await TestBed.configureTestingModule({
      imports: [NotifierNotificationComponent],
      providers: [provideAppNotifier()]
    }).compileComponents();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders the message, the countdown bar and a dismiss button for a success toast', () => {
    render();

    expect(hostClasses()).toContain('notifier__notification--success');
    expect(fixture.nativeElement.querySelector('.message').textContent.trim())
      .toBe('Operation completed successfully');
    expect(timerBar()).not.toBeNull();
    // The bar's CSS animation runs for exactly as long as the auto-hide timer.
    expect(timerBar().style.animationDuration).toBe('5000ms');
    expect(dismissButton()).not.toBeNull();
  });

  it('gives each type its own class and icon', () => {
    for (const [type, icon] of [
      ['success', 'al-ico-success'],
      ['error', 'al-ico-dialog-x'],
      ['warn', 'al-ico-alert'],
      ['info', 'al-ico-info-circle']
    ]) {
      render({type});
      expect(hostClasses()).toContain(`notifier__notification--${type}`);
      expect(fixture.nativeElement.querySelector('.notifier__icon-type mat-icon').getAttribute('fonticon'))
        .toBe(icon);
    }
  });

  it('keeps an error toast open with no countdown bar', async () => {
    render({type: 'error', message: 'Something went wrong'});
    component.show();
    fixture.detectChanges();

    // behaviour.autoHide.error is false, so there is nothing to count down.
    expect(timerBar()).toBeNull();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(dismissed).toEqual([]);
  });

  it('hides an auto-hiding toast once its duration elapses', async () => {
    render();
    component.show();

    // The timer resolves a promise, so the dismiss lands a microtask after the timeout fires.
    await vi.advanceTimersByTimeAsync(4_999);
    expect(dismissed).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(dismissed).toEqual(['n1']);
  });

  it('lets a per-notification autoHide override the global default', async () => {
    render({autoHide: 2_000});
    component.show();
    fixture.detectChanges();

    expect(timerBar().style.animationDuration).toBe('2000ms');
    await vi.advanceTimersByTimeAsync(1_999);
    expect(dismissed).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(dismissed).toEqual(['n1']);
  });

  it('keeps a success toast with autoHide:false open and barless', async () => {
    render({autoHide: false});
    component.show();
    fixture.detectChanges();

    expect(timerBar()).toBeNull();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(dismissed).toEqual([]);
  });

  it('pauses the countdown while hovered and resumes it on mouseout', async () => {
    render();
    component.show();
    fixture.detectChanges();
    expect(timerBar().style.animationPlayState).toBe('running');

    await vi.advanceTimersByTimeAsync(1_000);
    fixture.nativeElement.dispatchEvent(new Event('mouseover'));
    fixture.detectChanges();
    expect(timerBar().style.animationPlayState).toBe('paused');

    // Hovering holds the toast open for as long as the pointer stays on it.
    await vi.advanceTimersByTimeAsync(60_000);
    expect(dismissed).toEqual([]);

    fixture.nativeElement.dispatchEvent(new Event('mouseout'));
    fixture.detectChanges();
    expect(timerBar().style.animationPlayState).toBe('running');

    // Only the remaining 4s are left to run — the first second was already spent.
    await vi.advanceTimersByTimeAsync(3_999);
    expect(dismissed).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(dismissed).toEqual(['n1']);
  });

  it('leaves the depleted countdown bar in place while the toast animates out (DAG-20005)', () => {
    render();
    component.show();
    fixture.detectChanges();
    expect(timerBar().classList).toContain('notifier__timer-bar--running');

    component.hide();
    fixture.detectChanges();

    // hide() must not drop the --running class: without it the CSS animation stops and the bar
    // reverts to its base scaleX(1), snapping back to full for the length of the hide animation.
    expect(timerBar()).not.toBeNull();
    expect(timerBar().classList).toContain('notifier__timer-bar--running');
  });

  it('emits the notification id when the dismiss button is clicked', () => {
    render();
    dismissButton().click();

    expect(dismissed).toEqual(['n1']);
  });

  it('an action link dispatches its actions and dismisses the toast', () => {
    const restore = {type: '[VIEW] [add message]', severity: 'success', msg: 'tag has been restored'};
    render({actions: [{name: 'Undo', actions: [restore]}]});

    const link = fixture.nativeElement.querySelector('a.user-action') as HTMLElement;
    expect(link.textContent.trim()).toBe('Undo');
    link.click();

    // Clicking the link dismisses the toast and hands the actions to the notification's observer,
    // which is what the layout effect dispatches into the store.
    expect(dismissed).toEqual(['n1']);
    const emitted: unknown[][] = [];
    observer.subscribe(actions => emitted.push(actions));
    component.hide();
    expect(emitted).toEqual([[restore]]);
  });

  it('reports no actions for a toast that was never acted on', () => {
    render();
    const emitted: unknown[][] = [];
    observer.subscribe(actions => emitted.push(actions));

    component.hide();
    expect(emitted).toEqual([[]]);
  });
});
