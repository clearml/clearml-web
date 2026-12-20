import {Component, computed, inject, OnDestroy} from '@angular/core';
import {ActivatedRoute, Router, RouterOutlet} from '@angular/router';
import {Store} from '@ngrx/store';
import {setBreadcrumbsOptions} from '@common/core/actions/projects.actions';
import {servingFeature} from '@common/serving/serving.reducer';
import {ServingActions} from '@common/serving/serving.actions';
import {Link} from '~/features/experiments/experiments.consts';
import {EndpointStats} from '~/business-logic/model/serving/endpointStats';
import {RouterTabNavBarComponent} from '@common/shared/components/router-tab-nav-bar/router-tab-nav-bar.component';
import {MatIconButton} from '@angular/material/button';
import {PushPipe} from '@ngrx/component';
import {MatIconModule} from '@angular/material/icon';
import {IBreadcrumbsOptions} from '@common/layout/breadcrumbs/breadcrumbs.component';


@Component({
  selector: 'sm-serving-info',
  templateUrl: './serving-info.component.html',
  styleUrls: ['./serving-info.component.scss'],
  imports: [
    RouterOutlet,
    RouterTabNavBarComponent,
    MatIconModule,
    MatIconButton,
    PushPipe
  ]
})
export class ServingInfoComponent implements OnDestroy {
  private router = inject(Router);
  private store = inject(Store);
  private route = inject(ActivatedRoute);

  public minimized: boolean;

  protected splitSize$ = this.store.select(servingFeature.selectSplitSize);
  private selectedEndpoint = this.store.selectSignal(servingFeature.selectSelectedEndpoint);
  links = computed<Link[]>(() => (this.selectedEndpoint() as EndpointStats & {loading?: boolean})?.loading ?
    [{name: 'details', url: ['loading']}] as Link[] :
    [
      {name: 'details', url: ['general']},
      {name: 'monitor', url: ['monitor']}
    ] as Link[]
  );

  constructor( ) {
    this.setupBreadcrumbsOptions();
  }

  ngOnDestroy(): void {
    this.store.dispatch(ServingActions.setSelectedServingEndpoint({endpoint: null}));
    this.store.dispatch(ServingActions.setTableViewMode({mode: 'table'}));
  }

  setupBreadcrumbsOptions() {
    // This panel is also mounted inside other features (e.g. the admin dashboard's Endpoints tab),
    // which own the feature crumb; `servingBreadcrumbs` route data lets the host supply its own
    // instead of having 'Endpoints' replace it.
    const hostBreadcrumbs = this.route.snapshot.data.servingBreadcrumbs as Partial<IBreadcrumbsOptions>;
    this.store.dispatch(setBreadcrumbsOptions({
      breadcrumbOptions: {
        showProjects: false,
        featureBreadcrumb: {name: 'Endpoints'},
        ...hostBreadcrumbs
      }
    }));
  }

  closePanel() {
    return this.router.navigate(['..'], {relativeTo: this.route, queryParamsHandling: 'merge'});
  }
}

