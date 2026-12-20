import {TestBed} from '@angular/core/testing';
import {Component} from '@angular/core';
import {provideRouter, Router, Routes} from '@angular/router';
import {MockStore, provideMockStore} from '@ngrx/store/testing';
import {ConfigurationService} from '@common/shared/services/configuration.service';
import {CrumbTypeEnum, IBreadcrumbsLink, IBreadcrumbsOptions} from '@common/layout/breadcrumbs/breadcrumbs.component';
import {selectHasProjectId} from '@common/layout/layout.selectors';
import {selectBreadcrumbOptions, selectProjectAncestors, selectSelectedProject} from '@common/core/reducers/projects.reducer';
import {selectBreadcrumbs} from '@common/core/reducers/view.reducer';
import {setBreadcrumbs} from '@common/core/actions/router.actions';
import {BreadcrumbsService, NAV_CRUMBS} from './breadcrumbs.service';

@Component({template: ''})
class EmptyComponent {}

const feature = (name: string): IBreadcrumbsLink[][] => [[{name, type: CrumbTypeEnum.Feature}]];

const routes: Routes = [
  {path: 'pipelines', component: EmptyComponent, data: {staticBreadcrumb: feature('PIPELINES')}},
  {path: 'pipelines/task', component: EmptyComponent, data: {staticBreadcrumb: feature('My task')}},
  {
    path: 'pipelines/settings', component: EmptyComponent,
    data: {staticBreadcrumb: [[{name: 'Build', type: CrumbTypeEnum.Feature}, {name: 'Pipelines', type: CrumbTypeEnum.SubFeature}]]}
  },
  {path: 'models', component: EmptyComponent, data: {staticBreadcrumb: feature('Models')}}
];

const pipelinesTrail: IBreadcrumbsLink[] = [
  {name: 'Build', type: CrumbTypeEnum.Feature},
  {name: 'Pipelines', url: '/pipelines', type: CrumbTypeEnum.SubFeature}
];

describe('BreadcrumbsService', () => {
  let store: MockStore;
  let router: Router;
  let dispatched: IBreadcrumbsLink[][][];

  const setup = (navCrumbs?: (path: string) => IBreadcrumbsLink[]) => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideMockStore({
          selectors: [
            {selector: selectHasProjectId, value: false},
            {selector: selectBreadcrumbs, value: [[{}]]},
            {selector: selectProjectAncestors, value: null},
            {selector: selectBreadcrumbOptions, value: null},
            {selector: selectSelectedProject, value: null}
          ]
        }),
        {provide: ConfigurationService, useValue: {configuration: () => ({})}},
        ...(navCrumbs ? [{provide: NAV_CRUMBS, useValue: navCrumbs}] : [])
      ]
    });
    store = TestBed.inject(MockStore);
    router = TestBed.inject(Router);
    dispatched = [];
    store.scannedActions$.subscribe(action => {
      if (action.type === setBreadcrumbs.type) {
        dispatched.push((action as ReturnType<typeof setBreadcrumbs>).breadcrumbs);
      }
    });
    TestBed.inject(BreadcrumbsService);
  };

  const navCrumbs = (path: string) => path.startsWith('/pipelines') ? pipelinesTrail : [];

  it('puts the sidebar trail in front of a feature crumb named like its sidebar item', async () => {
    setup(navCrumbs);
    await router.navigateByUrl('/pipelines');
    expect(dispatched.at(-1)).toEqual([[pipelinesTrail[0], {name: 'Pipelines', type: CrumbTypeEnum.Feature}]]);
  });

  it('leaves a feature crumb named otherwise as it is', async () => {
    setup(navCrumbs);
    await router.navigateByUrl('/pipelines/task');
    expect(dispatched.at(-1)).toEqual(feature('My task'));
  });

  it('leaves crumbs already built from the sidebar as they are', async () => {
    setup(navCrumbs);
    await router.navigateByUrl('/pipelines/settings');
    expect(dispatched.at(-1)).toEqual(routes[2].data.staticBreadcrumb);
  });

  it('leaves a page outside the sidebar as it is', async () => {
    setup(navCrumbs);
    await router.navigateByUrl('/models');
    expect(dispatched.at(-1)).toEqual(feature('Models'));
  });

  it('changes nothing without a sidebar', async () => {
    setup();
    await router.navigateByUrl('/pipelines');
    expect(dispatched.at(-1)).toEqual(feature('PIPELINES'));
  });

  it('puts the sidebar trail in front of the feature crumb of breadcrumb options, keeping its link', async () => {
    vi.useFakeTimers();
    try {
      setup(navCrumbs);
      await router.navigateByUrl('/pipelines');
      const options: IBreadcrumbsOptions = {
        showProjects: false,
        featureBreadcrumb: {name: 'PIPELINES', url: 'pipelines/*/projects'}
      };
      store.overrideSelector(selectBreadcrumbOptions, options);
      store.refreshState();
      vi.advanceTimersByTime(250);
      expect(dispatched.at(-1)[0]).toEqual([pipelinesTrail[0], {name: 'Pipelines', url: 'pipelines/*/projects'}]);
    } finally {
      vi.useRealTimers();
    }
  });

  // DAG-20977: a Home is always top-level, so it is only ever the selected project's crumb, which
  // each page builds from its name - the service marks it, once for every page
  it('marks the crumb of the selected project when that project is a Home', async () => {
    vi.useFakeTimers();
    try {
      setup();
      await router.navigateByUrl('/models');
      const options: IBreadcrumbsOptions = {
        showProjects: true,
        featureBreadcrumb: {name: 'PROJECTS', url: 'projects'},
        projectsOptions: {basePath: 'projects', filterBaseNameWith: null, compareModule: null, showSelectedProject: true,
          selectedProjectBreadcrumb: {name: 'Home'}}
      } as IBreadcrumbsOptions;
      store.overrideSelector(selectProjectAncestors, []);
      store.overrideSelector(selectSelectedProject, {id: 'h1', name: 'Home', basename: 'Home', home: true});
      store.overrideSelector(selectBreadcrumbOptions, options);
      store.refreshState();
      vi.advanceTimersByTime(250);
      expect(dispatched.at(-1).flat().find(crumb => crumb.name === 'Home')?.home).toBe(true);

      // a page sets its options from the selected project, after the project is selected
      store.overrideSelector(selectSelectedProject, {id: 'p1', name: 'Home', basename: 'Home'});
      store.overrideSelector(selectBreadcrumbOptions, {...options});
      store.refreshState();
      vi.advanceTimersByTime(250);
      expect(dispatched.at(-1).flat().find(crumb => crumb.name === 'Home')?.home).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
