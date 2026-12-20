import {ActivatedRoute, Router} from '@angular/router';
import {EndpointStats} from '~/business-logic/model/serving/endpointStats';

/**
 * Navigate the endpoints view after the selected endpoint changed (or was cleared).
 *
 * Repo-agnostic: the base list route is discovered via the `servingList` route-data flag rather
 * than a hardcoded path, so this works for the shared Inference tab (webapp-common) and any
 * edition-specific list route (e.g. the enterprise Service/gateway tab) without webapp-common
 * knowing those routes exist.
 */
export function navigateAfterServingEndpointSelectionChanged(
  router: Router,
  route: ActivatedRoute,
  selectedEndpoint: EndpointStats | null,
  replaceUrl = false
): void {
  let activeChild = route.snapshot;
  while (activeChild && !['general', 'monitor', 'loading'].includes(activeChild?.firstChild?.url[0]?.path)) {
    activeChild = activeChild.firstChild;
  }
  activeChild = activeChild?.firstChild;
  const currentChildUrl = activeChild?.url?.[0]?.path ?? 'general';

  // Match on `routeConfig.data` (the raw per-route definition) rather than the merged/inherited
  // `snapshot.data`, so a child route inheriting the flag can't produce a false positive.
  let baseUrl = route;
  while (baseUrl && !baseUrl.snapshot.routeConfig?.data?.['servingListRoute']) {
    baseUrl = baseUrl.firstChild;
  }
  const listSegment = baseUrl?.snapshot.routeConfig?.path ?? 'active';

  if (selectedEndpoint) {
    const isLoading = (selectedEndpoint as EndpointStats & {loading?: boolean}).loading;
    const childUrl = isLoading ? 'loading' : (currentChildUrl === 'loading' ? 'general' : currentChildUrl);
    router.navigate([selectedEndpoint.id, childUrl], {
      queryParamsHandling: 'preserve',
      relativeTo: baseUrl
    });
  } else if (baseUrl) {
    // Back to the list, resolved relative to the list route itself so this works wherever that
    // route is mounted (top-level `endpoints/…` or nested, e.g. `admin-dashboard/endpoints`).
    router.navigate(['..', listSegment], {relativeTo: baseUrl, queryParamsHandling: 'preserve', replaceUrl});
  } else {
    router.navigate(['endpoints', listSegment], {queryParamsHandling: 'preserve', replaceUrl});
  }
}
