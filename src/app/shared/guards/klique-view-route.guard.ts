import {ActivatedRouteSnapshot, CanActivateFn, RouterStateSnapshot} from '@angular/router';
import {FeaturesEnum} from '~/business-logic/model/users/featuresEnum';
import {Environment} from 'src/environments/base';

/**
 * KliqueView is an Enterprise-only "view as role" feature. In the open edition it is always
 * disabled (Environment.KliqueView is undefined), so the guard below is a pass-through. The
 * pure helpers are still exported because shared webapp-common code imports them; they degrade
 * to "everything is accessible" when no Klique configuration is present.
 */

/** Extracts the first path segment from a URL string, e.g. '/projects/123' → 'projects'. */
export function getTopLevelPath(url: string): string {
  return url.split('/').filter(Boolean)[0]?.split('?')[0] ?? '';
}

/**
 * Returns true when `role` is permitted to visit `topPath` according to the
 * KliqueView configuration in the environment. With no Klique configuration
 * (open edition) every route is accessible.
 */
export function canRoleAccessRoute(
  role: string,
  topPath: string,
  config: Pick<Environment, 'KliqueAdminOnlyPaths' | 'KliqueRouteFeatures' | 'KliqueFeaturesPerRole'>
): boolean {
  if ((config.KliqueAdminOnlyPaths ?? []).includes(topPath)) {
    return role === 'admin';
  }
  const routeFeatures = config.KliqueRouteFeatures;
  if (!routeFeatures) return true;

  const required = routeFeatures[topPath];
  if (required === undefined) return true; // no Klique restriction on this path

  const allowed = config.KliqueFeaturesPerRole?.[role] ?? [];
  const requiredArr: FeaturesEnum[] = Array.isArray(required) ? required : [required];
  return requiredArr.every(f => allowed.includes(f));
}

export interface KliqueViewRouteGuardOptions {
  openInNewTabWithoutPrompt?: boolean;
}

type KliqueViewRouteGuardFn = (
  route: ActivatedRouteSnapshot,
  state: RouterStateSnapshot,
  options?: KliqueViewRouteGuardOptions
) => ReturnType<CanActivateFn>;

/** Open edition: KliqueView is disabled, so all navigation passes through unrestricted. */
export const kliqueViewRouteGuard: KliqueViewRouteGuardFn = () => true;
