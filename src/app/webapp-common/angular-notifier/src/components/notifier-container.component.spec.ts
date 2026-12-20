import {ComponentFixture, TestBed} from '@angular/core/testing';
import {NotifierContainerComponent} from './notifier-container.component';
import {NotifierService} from '../services/notifier.service';
import {provideNotifier} from '../provide-notifier';

// The container owns the on-screen stack: it renders one notification component per live toast
// and drops it again when the toast is dismissed. Covered here rather than in an e2e spec for
// the reason given in notifier-notification.component.spec.ts — the notifier has no page of its
// own, and driving it from the browser meant going through Angular's dev-mode debug API.

describe('NotifierContainerComponent', () => {
  let fixture: ComponentFixture<NotifierContainerComponent>;
  let notifier: NotifierService;

  const toasts = () => fixture.nativeElement.querySelectorAll('notifier-notification');

  const show = async (message: string, type = 'success') => {
    notifier.show({type, message});
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NotifierContainerComponent],
      providers: [provideNotifier({
        theme: 'material',
        behaviour: {autoHide: {default: 5000, error: false}},
        position: {
          vertical: {position: 'top', distance: 12, gap: 10},
          horizontal: {position: 'right', distance: 12}
        },
        // element.animate (Web Animations API) is not implemented in the unit DOM.
        animations: {enabled: false}
      })]
    }).compileComponents();

    fixture = TestBed.createComponent(NotifierContainerComponent);
    notifier = TestBed.inject(NotifierService);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('stacks the toasts that are up at the same time', async () => {
    await show('First toast');
    await show('Second toast');

    expect(toasts().length).toBe(2);
    const messages = [...fixture.nativeElement.querySelectorAll('.message')].map(
      (el: HTMLElement) => el.textContent.trim());
    expect(messages).toEqual(['First toast', 'Second toast']);
  });

  it('removes only the dismissed toast from the stack', async () => {
    await show('First toast');
    await show('Second toast');

    const second = toasts()[1] as HTMLElement;
    (second.querySelector('.notifier__notification-button button') as HTMLElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(toasts().length).toBe(1);
    expect(fixture.nativeElement.querySelector('.message').textContent.trim()).toBe('First toast');
  });
});
