import {Component, computed, effect, inject, input, OnInit, signal, Type, untracked} from '@angular/core';
import {ChangesService} from '@common/shared/services/changes.service';
import {Store} from '@ngrx/store';
import {
  selectActiveWorkspace,
  selectCurrentUser,
  selectEnterprisePackages,
  selectIsAdmin,
  selectIsAdminInActiveWorkspace
} from '../../core/reducers/users-reducer';
import {logout, showEnterprisePackages} from '../../core/actions/users.actions';
import {setAutoRefresh, setViewAsRole, userThemeChanged} from '../../core/actions/layout.actions';
import {MatDialog} from '@angular/material/dialog';
import {ConfigurationService} from '../../shared/services/configuration.service';
import {
  GetCurrentUserResponseUserObjectCompany
} from '~/business-logic/model/users/getCurrentUserResponseUserObjectCompany';
import {debounceTime, distinctUntilChanged, filter} from 'rxjs/operators';
import {selectRouterUrl} from '../../core/reducers/router-reducer';
import {TipsService} from '../../shared/services/tips.service';
import {McpServerHelpComponent} from '../mcp-server-help/mcp-server-help.component';
import {ActivatedRoute, NavigationEnd, Router, RouterLink} from '@angular/router';
import {LoginService} from '~/shared/services/login.service';
import {selectUserSettingsNotificationPath} from '~/core/reducers/view.reducer';
import {selectInvitesPending, selectRoleOptions} from '~/core/reducers/users.reducer';
import {takeUntilDestroyed, toSignal} from '@angular/core/rxjs-interop';
import {selectDarkTheme, selectForcedTheme, selectHeaderMenu, selectHideAutoRefresh, selectUserTheme, selectViewAsRole} from '@common/core/reducers/view.reducer';
import {AppearanceComponent, AppearanceDialogData} from '../appearance/appearance.component';
import {BreadcrumbsComponent} from '@common/layout/breadcrumbs/breadcrumbs.component';
import {RefreshButtonComponent} from '@common/shared/components/refresh-button/refresh-button.component';
import {HeaderUserMenuActionsComponent} from '~/layout/header/header-user-menu-actions/header-user-menu-actions.component';
import {ShowOnlyUserWorkComponent} from '@common/shared/components/show-only-user-work/show-only-user-work.component';
import {HeaderNavbarTabsComponent} from '@common/layout/header-navbar-tabs/header-navbar-tabs.component';
import {MatIconModule} from '@angular/material/icon';
import {MatMenu, MatMenuItem, MatMenuTrigger} from '@angular/material/menu';
import {NgOptimizedImage} from '@angular/common';
import {TooltipDirective} from '@common/shared/ui-components/indicators/tooltip/tooltip.directive';
import {ShowTooltipIfEllipsisDirective} from '@common/shared/ui-components/indicators/tooltip/show-tooltip-if-ellipsis.directive';
import {MatIconButton} from '@angular/material/button';
import {take} from 'rxjs';
import {MenuComponent} from '@common/shared/ui-components/panel/menu/menu.component';
import {getRoleOptions} from '~/core/actions/users.action';
import {canRoleAccessRoute, getTopLevelPath} from '~/shared/guards/klique-view-route.guard';
import {AdminSettingsLayoutService} from '@common/shared/services/admin-settings-layout.service';

@Component({
  selector: 'sm-header',
  templateUrl: './header.component.html',
  styleUrls: ['./header.component.scss'],
  host: {
    '(document:keydown)': 'globalSearchTrigger($event)'
  },
  imports: [
    BreadcrumbsComponent,
    RefreshButtonComponent,
    HeaderUserMenuActionsComponent,
    ShowOnlyUserWorkComponent,
    HeaderNavbarTabsComponent,
    MatIconModule,
    MatMenu,
    RouterLink,
    MatMenuItem,
    MatMenuTrigger,
    NgOptimizedImage,
    TooltipDirective,
    ShowTooltipIfEllipsisDirective,
    MatIconButton,
    MenuComponent
  ]
})
export class HeaderComponent implements OnInit {
  private store = inject(Store);
  private dialog = inject(MatDialog);
  public tipsService = inject(TipsService);
  public changesService = inject(ChangesService);
  private loginService = inject(LoginService);
  private router = inject(Router);
  private activeRoute = inject(ActivatedRoute);
  private configService = inject(ConfigurationService);
  protected adminSettingsLayout = inject(AdminSettingsLayoutService);
  private searchComponentPromise: Promise<Type<unknown>>;

  isShareMode = input<boolean>();
  isLogin = input<boolean>();
  hideMenus = input<boolean>();

  protected environment = this.configService.configuration;
  protected url = this.store.selectSignal(selectRouterUrl);
  protected user = this.store.selectSignal(selectCurrentUser);
  protected isAdmin = this.store.selectSignal(selectIsAdmin);
  protected enterprisePackages = this.store.selectSignal(selectEnterprisePackages);
  protected userNotificationPath = this.store.selectSignal(selectUserSettingsNotificationPath);
  protected invitesPending = this.store.selectSignal(selectInvitesPending);
  protected darkTheme = this.store.selectSignal(selectDarkTheme);
  protected forcedTheme = this.store.selectSignal(selectForcedTheme);
  protected userFocus = signal<boolean>(false);
  protected hideSideNav = signal<boolean>(false);
  private routeAutoRefresh = signal<boolean>(false);
  private hideAutoRefresh = this.store.selectSignal(selectHideAutoRefresh);
  protected showAutoRefresh = computed(() => this.routeAutoRefresh() && !this.hideAutoRefresh());
  protected searchActive = signal(false);
  public activeWorkspace = toSignal<GetCurrentUserResponseUserObjectCompany>(this.store.select(selectActiveWorkspace)
    .pipe(
      filter(workspace => !!workspace),
      distinctUntilChanged()
    )
  );

  protected contextNavbar = this.store.selectSignal(selectHeaderMenu);
  contextNavbarLength = computed(() => {
    return this.contextNavbar()?.length;
  });

  protected isAdminSettingsPage = computed(() => {
    const url = this.url();
    // Only /settings still has a menu of its own beside the page (an app may list /admin-settings in its sidebar).
    return url?.startsWith('/settings') || false;
  });

  protected readonly kliqueView = computed(() => this.configService.configuration().KliqueView);
  protected readonly roleOptions = this.store.selectSignal(selectRoleOptions);
  protected readonly userInitials = computed(() => {
    const name = this.user()?.name ?? '';
    return name.trim().split(/\s+/).filter(Boolean).slice(0, 2)
      .map(p => p[0]?.toUpperCase() ?? '').join('');
  });

  protected readonly viewAsDisplayName = computed(() => {
    const role = this.viewAsRole();
    return this.roleOptions().find(o => o.role === role)?.display_name ?? role ?? '';
  });

  protected readonly filteredRoleOptions = computed(() => {
    const roles = this.roleOptions();
    const currentRole = this.user()?.role as string | undefined;
    if (!currentRole || !roles.length) return roles;
    const idx = roles.findIndex(r => r.role === currentRole);
    return idx === -1 ? roles : roles.slice(idx);
  });
  private readonly storeViewAsRole = this.store.selectSignal(selectViewAsRole);
  // Falls back to the user's own role when the store has not been initialised yet.
  protected readonly viewAsRole = computed(() =>
    this.storeViewAsRole() ?? (this.user()?.role as string) ?? null
  );

  private readonly isAdminInActiveWorkspace = this.store.selectSignal(selectIsAdminInActiveWorkspace);
  /**
   * Whether Settings has anything for this user (DAG-20524). In the enterprise
   * app it holds administration only - a user's personal settings are My
   * Setup's tabs - so it is offered to an administrator, and not in
   * KliqueView, whose administration is under Admin Settings. Open-source and
   * community servers keep their personal Settings pages, so everyone there
   * keeps the entry.
   */
  protected readonly showSettings = computed(() =>
    !this.configService.configuration().enterpriseServer
    || (!this.kliqueView() && !!this.isAdminInActiveWorkspace())
  );

  // Global search (button + ctrl/cmd + k) is unavailable in KliqueView for any
  // role other than "user" and "admin".
  protected readonly globalSearchAvailable = computed(() =>
    !this.kliqueView() || ['user', 'admin'].includes(this.viewAsRole())
  );

  // Ctrl + K -> Global Search Dialog
  globalSearchTrigger(e: KeyboardEvent): void {
    if (!this.globalSearchAvailable()) {
      return;
    }
    const isModifierPressed = e.metaKey || e.ctrlKey;
    const isKPressed = e.key.toLowerCase() === 'k';
    if (isModifierPressed && isKPressed && this.dialog.openDialogs.length === 0) {
      e.preventDefault();
      e.stopPropagation();
      document.body.querySelectorAll('.cdk-overlay-backdrop').forEach((c: HTMLDivElement) => c.click());
      document.body.querySelectorAll('.cdk-overlay-container').forEach((c: HTMLDivElement) => c.click());
      this.openGlobalSearch();
    }
  }

  openGlobalSearchIfNeeded() {
    if (this.dialog.openDialogs.length === 0 && (this.activeRoute.snapshot.queryParams.gq || this.activeRoute.snapshot.queryParams.tab)) {
      this.openGlobalSearch();
    }
    this.getRouteData();
  }

  constructor() {
    this.getRouteData();
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        debounceTime(100),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.openGlobalSearchIfNeeded();
      });

    // The viewAsRole URL query param is restored to the store by
    // KliqueViewRoleSyncEffects (kept in the URL so back/forward and refresh work).

    // Seed the store with the user's own role on first load so that
    // CheckPermissionDirective and the side nav apply filtering immediately.
    // Skip when the URL carries a viewAsRole param so we don't override it
    // (KliqueViewRoleSyncEffects restores that param into the store).
    effect(() => {
      const role = this.user()?.role as string;
      if (this.configService.configuration().KliqueView && role) {
        untracked(() => {
          const hasViewAsRoleParam = new URLSearchParams(window.location.search).has('viewAsRole');
          if (this.storeViewAsRole() === null && !hasViewAsRoleParam) {
            this.store.dispatch(setViewAsRole({role}));
          }
        });
      }
    });
  }

  ngOnInit(): void {
    this.openGlobalSearchIfNeeded();
    // Fetch role options once here (KliqueView only); all other consumers read them from the store.
    if (this.kliqueView()) {
      this.store.dispatch(getRoleOptions());
    }
  }

  getRouteData() {
    this.userFocus.set(!!this.activeRoute?.firstChild?.snapshot.data?.userFocus);
    this.hideSideNav.set(this.activeRoute?.firstChild?.snapshot.data.hideSideNav);
    let active = false;
    let last = this.activeRoute;
    while (last.firstChild) {
      if (last.snapshot.data.search !== undefined) {
        active = last.snapshot.data.search;
      }
      last = last.firstChild;
    }
    this.routeAutoRefresh.set(last.snapshot.data.showAutoRefresh);
    this.searchActive.set(active || last.snapshot.data.search);
  }

  protected getRoleIcon(role: string): string {
    const icons: Record<string, string> = {
      admin:    'al-ico-admin-settings',
      user:     'al-ico-gpu',
      consumer: 'al-ico-type-application',
    };
    return icons[role] ?? 'al-ico-account';
  }

  viewAs(role: string) {
    this.store.dispatch(setViewAsRole({role}));
    const config = this.configService.configuration();
    if (config.KliqueView) {
      const topPath = getTopLevelPath(this.router.url);
      if (!canRoleAccessRoute(role, topPath, config)) {
        const landing = config.KliqueDefaultLanding?.[role] ?? '/';
        this.router.navigateByUrl(landing);
      }
    }
  }

  logout() {
    this.loginService.clearLoginCache();
    this.store.dispatch(logout({}));
  }

  openWelcome(event: MouseEvent) {
    event.preventDefault();
    // Loaded on demand - the welcome dialog embeds the YouTube player
    import('../welcome-message/welcome-message.component')
      .then(m => this.dialog.open(m.WelcomeMessageComponent, {data: {step: 2}, panelClass: 'dialog-md'}));
  }

  openEnterprisePackages(event: MouseEvent) {
    event.preventDefault();
    this.store.dispatch(showEnterprisePackages());
  }

  openMcpServerHelp(event: MouseEvent) {
    event.preventDefault();
    this.dialog.open(McpServerHelpComponent, {panelClass: 'dialog-md'});
  }

  openAppearance(event: MouseEvent) {
    event.preventDefault();
    this.dialog.open<AppearanceComponent, AppearanceDialogData>(AppearanceComponent, {
      data: {
        userTheme: this.store.selectSignal(selectUserTheme),
        imgBasePath: 'app/webapp-common/assets/icons/theme/theme-scr-',
      }
    }).afterClosed()
      .pipe(
        take(1),
        filter(theme => !!theme)
      )
      .subscribe(theme => this.store.dispatch(userThemeChanged({theme})));
  }

  toggleAutoRefresh(autoRefresh: boolean) {
    this.store.dispatch(setAutoRefresh({autoRefresh}));
  }

  openGlobalSearch() {
    if (!this.searchComponentPromise) {
      this.searchComponentPromise = import(
        '@common/dashboard-search/global-search-dialog/global-search-dialog.component'
        ).then(({GlobalSearchDialogComponent}) => GlobalSearchDialogComponent);
    }

    this.searchComponentPromise.then(component => {
      this.dialog.open(component, {
        // Wide enough for the full tab strip (~894px with every feature enabled) to sit on
        // one row: 1060 - 64 dialog padding - 32 host inset - 12 gap - 40 filter button.
        // maxWidth keeps it inside narrow viewports, where the tabs paginate as before.
        width: '1060px',
        maxWidth: '90vw',
        enterAnimationDuration: 0
      });
    });
  }
}
