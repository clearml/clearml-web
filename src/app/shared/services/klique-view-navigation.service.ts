import {EnvironmentInjector, inject, Injectable, runInInjectionContext} from '@angular/core';
import {ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree} from '@angular/router';
import {isObservable, of} from 'rxjs';
import {take} from 'rxjs/operators';
import {kliqueViewRouteGuard} from '~/shared/guards/klique-view-route.guard';

@Injectable({providedIn: 'root'})
export class KliqueViewNavigationService {
  private router = inject(Router);
  private injector = inject(EnvironmentInjector);

  /**
   * Navigate to a route through the KliqueView "view as" guard.
   *
   * In the open edition KliqueView is disabled, so the guard always permits the navigation
   * and this behaves like a plain router navigation (optionally opening in a new tab).
   *
   * @param commands a router-link array (e.g. ['/projects', id, 'tasks', taskId]) or a URL string.
   * @param openInNewTab open allowed navigations in a new tab instead of navigating in place.
   */
  navigate(commands: unknown[] | string, openInNewTab = false): void {
    const targetUrl = Array.isArray(commands)
      ? this.router.createUrlTree(commands)
      : this.router.parseUrl(commands.startsWith('/') ? commands : `/${commands}`);
    const state = {url: this.router.serializeUrl(targetUrl)} as RouterStateSnapshot;
    const guardResult = runInInjectionContext(this.injector, () =>
      kliqueViewRouteGuard({} as ActivatedRouteSnapshot, state, {openInNewTabWithoutPrompt: true})
    );

    (isObservable(guardResult) ? guardResult : of(guardResult))
      .pipe(take(1))
      .subscribe(result => {
        const urlTree = result === true ? targetUrl : result instanceof UrlTree ? result : null;
        if (!urlTree) {
          return;
        }
        if (openInNewTab) {
          window.open(this.router.serializeUrl(urlTree), '_blank');
        } else {
          this.router.navigateByUrl(urlTree);
        }
      });
  }
}
