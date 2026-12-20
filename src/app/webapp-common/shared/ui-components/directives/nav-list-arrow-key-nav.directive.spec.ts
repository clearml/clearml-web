import {Component} from '@angular/core';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {NavListArrowKeyNavDirective} from './nav-list-arrow-key-nav.directive';

@Component({
  template: `
    <div smNavListArrowKeyNav>
      <a mat-list-item tabindex="0">Item 1</a>
      <a mat-list-item tabindex="0">Item 2</a>
      <button mat-list-item tabindex="0">Item 3</button>
    </div>
  `,
  imports: [NavListArrowKeyNavDirective],
})
class TestHostComponent {
}

describe('NavListArrowKeyNavDirective', () => {
  let fixture: ComponentFixture<TestHostComponent>;
  let items: HTMLElement[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestHostComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(TestHostComponent);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    items = Array.from(fixture.nativeElement.querySelectorAll('a[mat-list-item], button[mat-list-item]'));
  });

  afterEach(() => {
    fixture.nativeElement.remove();
  });

  function pressArrow(target: HTMLElement, key: 'ArrowDown' | 'ArrowUp'): void {
    target.dispatchEvent(new KeyboardEvent('keydown', {key, bubbles: true, cancelable: true}));
  }

  it('moves focus to the next item on ArrowDown', () => {
    items[0].focus();
    pressArrow(items[0], 'ArrowDown');
    expect(document.activeElement).toBe(items[1]);
  });

  it('moves focus to the previous item on ArrowUp', () => {
    items[1].focus();
    pressArrow(items[1], 'ArrowUp');
    expect(document.activeElement).toBe(items[0]);
  });

  it('wraps around from the last item to the first on ArrowDown', () => {
    items[items.length - 1].focus();
    pressArrow(items[items.length - 1], 'ArrowDown');
    expect(document.activeElement).toBe(items[0]);
  });

  it('wraps around from the first item to the last on ArrowUp', () => {
    items[0].focus();
    pressArrow(items[0], 'ArrowUp');
    expect(document.activeElement).toBe(items[items.length - 1]);
  });
});
