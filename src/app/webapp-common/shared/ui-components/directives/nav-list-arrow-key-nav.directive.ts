import {Directive, ElementRef, inject} from '@angular/core';

@Directive({
  selector: '[smNavListArrowKeyNav]',
  host: {
    '(keydown.arrowDown)': 'onArrowDown($event)',
    '(keydown.arrowUp)': 'onArrowUp($event)',
  },
})
export class NavListArrowKeyNavDirective {
  private elementRef = inject<ElementRef<HTMLElement>>(ElementRef);

  public onArrowDown(event: Event): void {
    this.focusSibling(event, 1);
  }

  public onArrowUp(event: Event): void {
    this.focusSibling(event, -1);
  }

  private focusSibling(event: Event, direction: 1 | -1): void {
    const items = Array.from(
      this.elementRef.nativeElement.querySelectorAll<HTMLElement>(
        'a[mat-list-item], button[mat-list-item], .mat-expansion-panel-header, [tabindex]:not([tabindex="-1"])'
      )
    ).filter(item => !item.closest('[inert]') && item.offsetParent !== null);

    if (!items.length) {
      return;
    }

    const currentIndex = items.indexOf(document.activeElement as HTMLElement);
    const nextIndex = (currentIndex + direction + items.length) % items.length;
    event.preventDefault();
    items[nextIndex].focus();
  }
}
