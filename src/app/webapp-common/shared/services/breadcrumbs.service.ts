import {computed, inject, Injectable, InjectionToken, signal} from '@angular/core';
import {Store} from '@ngrx/store';
import {combineLatest} from 'rxjs';
import {selectBreadcrumbOptions, selectProjectAncestors, selectSelectedProject} from '@common/core/reducers/projects.reducer';
import {debounceTime, distinctUntilChanged, filter, startWith} from 'rxjs/operators';
import {setBreadcrumbs, setWorkspaceNeutral} from '@common/core/actions/router.actions';
import {isExample} from '@common/shared/utils/shared-utils';
import {isHomeProject} from '@common/shared/utils/home-project';
import {CrumbTypeEnum, IBreadcrumbsLink} from '@common/layout/breadcrumbs/breadcrumbs.component';
import {setBreadcrumbsOptions} from '@common/core/actions/projects.actions';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {ActivatedRoute, NavigationEnd, Router} from '@angular/router';
import {selectFeatureParam, selectHasProjectId} from '@common/layout/layout.selectors';
import {selectBreadcrumbs} from '@common/core/reducers/view.reducer';
import {Title} from '@angular/platform-browser';
import {ConfigurationService} from '@common/shared/services/configuration.service';

/** The sidebar crumbs (section, groups, page) of a path; the app that has a sidebar provides them. */
export const NAV_CRUMBS = new InjectionToken<(path: string) => IBreadcrumbsLink[]>('NAV_CRUMBS', {
  providedIn: 'root',
  factory: () => () => []
});

@Injectable({
  providedIn: 'root'
})
export class BreadcrumbsService {
  private store = inject(Store);
  private router = inject(Router);
  public route = inject(ActivatedRoute);
  private titleService = inject(Title);
  private config = inject(ConfigurationService);
  private navCrumbs = inject(NAV_CRUMBS);
  private selectedProject = this.store.selectSignal(selectSelectedProject);
  protected staticBreadcrumb = signal(null)
  private title = computed(() => this.config.configuration().branding?.faviconUrl ? '' : this.config.configuration().brandName);
  private titlePrefix = computed(() => this.title() ? this.title() + ' - ' : '')

  constructor() {
    this.titleService.setTitle(this.title());
    this.store.select(selectBreadcrumbs)
      .pipe(takeUntilDestroyed())
      .subscribe(breadcrumbs => {
        const crumbs = breadcrumbs.flat().filter((breadcrumb => !!breadcrumb?.name)).map(breadcrumb => breadcrumb.name);
        if(crumbs.length > 0) {
          this.titleService.setTitle(`${this.titlePrefix()}${crumbs.join(' / ')}`);
        }
      });

    combineLatest([
      this.store.select(selectHasProjectId).pipe(startWith(false)),
      this.router.events.pipe(filter((event) => event instanceof NavigationEnd))
    ])
      .pipe(takeUntilDestroyed())
      .subscribe(([hasProjectId]) => {
        this.setCrumbs(hasProjectId);
      });


    this.store.select(selectFeatureParam)
      .pipe(
        takeUntilDestroyed(),
        distinctUntilChanged()
      )
      .subscribe(() => {
          this.store.dispatch(setBreadcrumbsOptions({breadcrumbOptions: null}));
        }
      );

    combineLatest([
      this.store.select(selectProjectAncestors),
      this.store.select(selectBreadcrumbOptions)
    ])
      .pipe(
        takeUntilDestroyed(),
        debounceTime(200),
        filter(([projectAncestors, breadcrumbOptions]) => !!breadcrumbOptions && (!breadcrumbOptions.showProjects || projectAncestors !== null)),
      )
      .subscribe(([projectAncestors, breadcrumbOptions]) => {
        const crumbAfterProject = breadcrumbOptions.subFeatureBreadcrumb &&
          (!breadcrumbOptions.subFeatureBreadcrumb.onlyWithProject || projectAncestors?.length > 0);
        // The selected project's crumb is built by each page from its name; a Home (DAG-20977) - always
        // top-level, so never an ancestor - gets its icon here, in one place. Read when the options
        // land: a page builds them from the selected project, so it is already in the store.
        const selectedCrumb = breadcrumbOptions.projectsOptions?.selectedProjectBreadcrumb;
        const projectCrumb = selectedCrumb && {...selectedCrumb, home: selectedCrumb.home ?? isHomeProject(this.selectedProject())};
        this.store.dispatch(setBreadcrumbs({
          breadcrumbs: [
            this.withNavTrail(breadcrumbOptions.featureBreadcrumb),
            ...([projectAncestors
              ?.filter(ancestor =>
                !breadcrumbOptions.projectsOptions.filterBaseNameWith ||
                !breadcrumbOptions.projectsOptions.filterBaseNameWith.includes(ancestor.basename)
              )
              .map(ancestor => ({
                name: ancestor.basename,
                example: isExample(ancestor),
                url: `${breadcrumbOptions.projectsOptions.basePath}/${ancestor.id}/projects`,
                type: CrumbTypeEnum.Project,
                hidden: ancestor.hidden,
                home: isHomeProject(ancestor),
                collapsable: true,
                queryParamsHandling: breadcrumbOptions.projectsOptions.queryParamsHandling
              } as IBreadcrumbsLink))
              .concat(projectCrumb?.url && crumbAfterProject ?
                [{...projectCrumb, type: CrumbTypeEnum.Project, collapsable: true, queryParamsHandling: breadcrumbOptions.projectsOptions.queryParamsHandling} as IBreadcrumbsLink] : []
              )
            ]),
            ...(projectCrumb && !(projectCrumb.url && projectAncestors && crumbAfterProject) ?
                [[{...projectCrumb, queryParamsHandling: breadcrumbOptions.projectsOptions.queryParamsHandling}]] : []
            ),
            ...(breadcrumbOptions.subFeatureBreadcrumb && (!breadcrumbOptions.subFeatureBreadcrumb.onlyWithProject || projectAncestors?.length > 0) ?
                [[breadcrumbOptions.subFeatureBreadcrumb]] : []
            ),
          ]
        }));
      });
  }

  private setCrumbs(hasProjectId: boolean) {
    let route = this.route.snapshot;
    let neutral = false;
    while (route.firstChild) {
      route = route.firstChild;
      if (route.data.workspaceNeutral !== undefined) {
        neutral = route.data.workspaceNeutral;
      }
    }
    const staticBreadcrumb = route?.data?.staticBreadcrumb;
    if (!hasProjectId && staticBreadcrumb) {
      this.store.dispatch(setBreadcrumbs({
        breadcrumbs: staticBreadcrumb[0]?.length === 1 && staticBreadcrumb[0][0].type === CrumbTypeEnum.Feature ?
          [this.withNavTrail(staticBreadcrumb[0][0]), ...staticBreadcrumb.slice(1)] :
          staticBreadcrumb,
        workspaceNeutral: neutral
      }));
    } else {
      this.store.dispatch(setWorkspaceNeutral({neutral}));
    }
  }

  /**
   * A page's feature crumb named like its sidebar item (PIPELINES ↔ Pipelines) gets the sidebar's trail in front of it
   * and the sidebar's name, as the pages built with the sidebar have. The crumb keeps its own link.
   */
  private withNavTrail(crumb: IBreadcrumbsLink): IBreadcrumbsLink[] {
    const trail = crumb?.name ? this.navCrumbs(this.router.url) : [];
    const page = trail.at(-1);
    return page && page.name?.toLowerCase() === crumb.name.toLowerCase() ?
      [...trail.slice(0, -1), {...crumb, name: page.name}] :
      [crumb];
  }
}
