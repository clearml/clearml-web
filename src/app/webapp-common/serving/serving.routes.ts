import {Routes} from '@angular/router';
import {CrumbTypeEnum, IBreadcrumbsLink} from '@common/layout/breadcrumbs/breadcrumbs.component';
import {servingProviders} from './serving.providers';

const endpointsBreadcrumb = {
  staticBreadcrumb: [[{
    name: 'ENDPOINTS',
    type: CrumbTypeEnum.Feature
  } as IBreadcrumbsLink]]
};

/**
 * Inference (model endpoints) tab route. Exported so edition-specific route trees — e.g. the
 * enterprise Service/gateway tab under `~/features/serving` — can compose it alongside their own
 * children under a single serving parent that provides the shared serving store (`servingProviders`).
 *
 * `servingListRoute: true` marks this as an endpoints-list route so the shared
 * `navigateAfterServingEndpointSelectionChanged` util can locate the base route without hardcoding
 * any edition-specific path.
 */
export const servingInferenceRoutes: Routes = [
  {
    path: 'active',
    data: {autoSearchTab: 'endpoints', servingListRoute: true},
    loadComponent: () => import('@common/serving/serving.component').then(c => c.ServingComponent),
    children: [
      {
        path: ':endpointId',
        loadComponent: () => import('@common/serving/serving-info/serving-info.component').then(c => c.ServingInfoComponent),
        children: [
          {path: '', redirectTo: 'general', pathMatch: 'full', data: {minimized: true}},
          {
            path: 'general',
            loadComponent: () => import('@common/serving/serving-general-info/serving-general-info.component').then(c => c.ServingGeneralInfoComponent),
            data: {minimized: true, ...endpointsBreadcrumb}
          },
          {
            path: 'monitor',
            loadComponent: () => import('@common/serving/serving-monitor/serving-monitor.component').then(c => c.ServingMonitorComponent),
            data: {minimized: true, ...endpointsBreadcrumb}
          },
          {
            path: 'loading',
            loadComponent: () => import('@common/serving/serving-loading-info/serving-loading-info.component').then(c => c.ServingLoadingInfoComponent),
            data: {minimized: true, ...endpointsBreadcrumb}
          }
        ]
      }
    ]
  }
];

/**
 * The serving parent route + its providers. Consumed directly by open-webapp (inference only).
 * The enterprise webapp loads `~/features/serving/serving.routes` instead, which rebuilds an
 * equivalent parent (reusing `servingProviders` + `servingInferenceRoutes`) and adds the Service tab.
 */
export const routes: Routes = [
  {
    path: '',
    data: endpointsBreadcrumb,
    providers: [servingProviders],
    // Bare `/endpoints` would otherwise activate this empty-path parent with no child: the router
    // treats "parent matched, no child matched, nothing left in the URL" as a successful navigation
    // (noLeftoversInUrl), so the ENDPOINTS breadcrumb renders, the outlet stays empty, and no list
    // component is ever constructed — a blank page with no data fetched and no error (DAG-20431).
    children: [{path: '', redirectTo: 'active', pathMatch: 'full'}, ...servingInferenceRoutes]
  }
];
