import {Directive, DestroyRef, ElementRef, OnInit, Renderer2, inject, input} from '@angular/core';

@Directive({
  selector: '[smAppStickyShadow]',
})
export class StickyShadowDirective implements OnInit {
  readonly stickyTop = input(0); // matches the `top` value used in CSS

  private el = inject(ElementRef<HTMLElement>);
  private renderer = inject(Renderer2);
  private destroyRef = inject(DestroyRef);

  private observer?: IntersectionObserver;
  private sentinel!: HTMLElement;

  ngOnInit(): void {
    // Create an invisible sentinel just above the sticky element
    this.sentinel = this.renderer.createElement('div');
    this.renderer.setStyle(this.sentinel, 'position', 'absolute');
    this.renderer.setStyle(this.sentinel, 'top', '0');
    this.renderer.setStyle(this.sentinel, 'height', '1px');
    this.renderer.setStyle(this.sentinel, 'width', '100%');
    this.renderer.setStyle(this.sentinel, 'pointer-events', 'none');

    const parent = this.el.nativeElement.parentElement;
    if (parent) {
      // parent needs position: relative for the sentinel to work correctly
      this.renderer.setStyle(parent, 'position', 'relative');
      this.renderer.insertBefore(parent, this.sentinel, this.el.nativeElement);
    }

    this.observer = new IntersectionObserver(
      ([entry]) => {
        // When sentinel is NOT intersecting => header is stuck
        const isStuck = !entry.isIntersecting;
        this.renderer[isStuck ? 'addClass' : 'removeClass'](
          this.el.nativeElement,
          'is-stuck'
        );
      },
      {
        threshold: [0],
        rootMargin: `-${this.stickyTop() + 1}px 0px 0px 0px`
      }
    );

    this.observer.observe(this.sentinel);

    this.destroyRef.onDestroy(() => {
      this.observer?.disconnect();
      this.sentinel?.remove();
    });
  }
}