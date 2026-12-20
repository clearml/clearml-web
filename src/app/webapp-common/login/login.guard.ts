import {inject} from '@angular/core';
import {CanActivateFn, Router} from '@angular/router';
import {map} from 'rxjs';
import {Store} from '@ngrx/store';
import {selectCurrentUser} from '@common/core/reducers/users-reducer';
import {LocationStrategy} from '@angular/common';
import {stripBaseHref} from '@common/shared/utils/shared-utils';

export const loginRequiredGuard: CanActivateFn = (route) => {
  const store = inject(Store);
  const router = inject(Router);
  const locationStrategy = inject(LocationStrategy);

  // parseUrl below routes through the Router, which re-prepends APP_BASE_HREF — strip any
  // base href already present in `redirect` so a subpath isn't duplicated ("/clearml/clearml").
  const redirectUrl = stripBaseHref((route.queryParams['redirect'] || '/').replace('/login', '/'), locationStrategy.getBaseHref());
  return store.select(selectCurrentUser)
    .pipe(map(user => !user ? true : router.parseUrl(redirectUrl)));
};

