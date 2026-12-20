import {Component, computed, effect, ElementRef, inject, viewChild} from '@angular/core';
import {Store} from '@ngrx/store';
import {selectActiveFeature, selectHeaderMenu} from '@common/core/reducers/view.reducer';
import {headerActions} from '@common/core/actions/router.actions';
import {MatTab, MatTabGroup, MatTabLabel} from '@angular/material/tabs';
import {MatIcon} from '@angular/material/icon';
import {FeaturePermissionService} from '~/shared/services/feature-permission.service';
import {NavigationCancel, NavigationCancellationCode, NavigationEnd, Router} from '@angular/router';
import {UpperCasePipe} from '@angular/common';
import {TooltipDirective} from '@common/shared/ui-components/indicators/tooltip/tooltip.directive';
import {SaferPipe} from '@common/shared/pipes/safe.pipe';
import {MAT_TOOLTIP_DEFAULT_OPTIONS, MatTooltipDefaultOptions} from '@angular/material/tooltip';
import {FormsModule} from '@angular/forms';
import {explicitEffect} from 'ngxtension/explicit-effect';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';


@Component({
  selector: 'sm-header-navbar-tabs',
  templateUrl: './header-navbar-tabs.component.html',
  styleUrls: ['./header-navbar-tabs.component.scss'],
  providers: [{
    provide: MAT_TOOLTIP_DEFAULT_OPTIONS,
    useValue: {showDelay: 500, position: 'below'} as MatTooltipDefaultOptions
  }],
  imports: [
    MatTabGroup,
    MatTab,
    MatTabLabel,
    MatIcon,
    UpperCasePipe,
    TooltipDirective,
    SaferPipe,
    FormsModule
  ]
})
export class HeaderNavbarTabsComponent {
  private store = inject(Store);
  private router = inject(Router);
  private featurePermission = inject(FeaturePermissionService);
  private elementRef = inject<ElementRef<HTMLElement>>(ElementRef);

  private rawContextNavbar = this.store.selectSignal(selectHeaderMenu);
  private activeFeature = this.store.selectSignal(selectActiveFeature);

  // Only render tabs the current (possibly simulated) role may access. Filtering here — rather
  // than via a structural directive in the template — keeps the rendered tabs, the click index
  // and the active-tab index aligned. A directive that hides a tab would shift every later tab.
  protected contextNavbar = computed(() => {
    const menu = this.rawContextNavbar();
    return menu ? menu.filter(route => this.featurePermission.hasFeature(route.permissionCheck)) : menu;
  });
  contextNavbarLength = computed(() => {
    return this.contextNavbar()?.length;
  });
  protected index = computed(() => {
    const active = this.activeFeature();
    return this.contextNavbar()?.findIndex(item =>
      item.featureName ?
        item.featureName === active :
        item.link ?
          (Array.isArray(item.link) ? item.link.at(-1) : item.link) === active :
          item.header === active
    ) ?? 0;
  });
  private tabGroup = viewChild(MatTabGroup);
  private lastKnownGoodIndex = this.index();
  private lastKnownGoodActive = this.activeFeature();
  private lastKnownGoodContextTabs = this.rawContextNavbar();

  // `_scrollToLabel` is a no-op when the label is already fully visible, and clamps itself to the
  // scrollable range, so it is safe to call on every resize.
  private scrollSelectedTabIntoView() {
    this.tabGroup()?._tabHeader?._scrollToLabel(this.index());
  }

  setFeature(index: number) {
    const route = this.contextNavbar()?.[index];
    if (route?.link && index !== this.index()) {
      this.store.dispatch(headerActions.setActiveTab({activeFeature: route.featureName ?? route.header}));
      if (typeof route.link === 'string') {
        this.router.navigateByUrl(route.link as string);
      } else {
        this.router.navigate(route.link as [], {
          queryParamsHandling: 'merge',
          ...(route.queryParams && {queryParams: route.queryParams, replaceUrl: true})
        });
      }
    }
  }

  constructor() {
    explicitEffect([this.contextNavbarLength],([currentTabsLength]) => {
      const tabGroupInstance = this.tabGroup();
      const currentIndex = this.index();

      if (tabGroupInstance && currentTabsLength) {
        window.setTimeout(() => {
          tabGroupInstance.selectedIndex = currentIndex;
          tabGroupInstance.updatePagination();
          this.scrollSelectedTabIntoView();
        });
      }
    });

    // Keep the selected tab fully visible whenever the header's geometry changes. Material scrolls
    // it into view only once — when the selected index changes — and only far enough for the label
    // to sit flush with the container's edge. Anything happening afterwards pushes it back out of
    // view, because Material's own resize handling realigns the ink bar and the paginators but
    // never re-scrolls: the labels growing (the icon font landing on a reload, counters arriving
    // with the tab set) or the window narrowing. DAG-20515.
    effect(onCleanup => {
      const host = this.tabGroup() ? this.elementRef.nativeElement : null;
      // The label strip's own width reflects the labels, the container's the space they get —
      // either one changing can clip the selected tab, so watch both.
      const tabList = host?.querySelector('.mat-mdc-tab-list');
      const labelContainer = host?.querySelector('.mat-mdc-tab-label-container');
      if (!tabList || !labelContainer || typeof ResizeObserver === 'undefined') {
        return;
      }
      const observer = new ResizeObserver(() => this.scrollSelectedTabIntoView());
      observer.observe(tabList);
      observer.observe(labelContainer);
      onCleanup(() => observer.disconnect());
    });


    this.router.events
      .pipe(takeUntilDestroyed())
      .subscribe((event) => {
        if (event instanceof NavigationEnd) {
          this.lastKnownGoodIndex = this.index();
          this.lastKnownGoodActive = this.activeFeature();
          this.lastKnownGoodContextTabs = this.rawContextNavbar();
        } else if (event instanceof NavigationCancel && event.code === NavigationCancellationCode.GuardRejected) {
          if (this.lastKnownGoodContextTabs && (this.tabGroup()?.selectedIndex !== this.lastKnownGoodIndex || this.lastKnownGoodContextTabs?.length !== this.rawContextNavbar()?.length)) {
            this.store.dispatch(headerActions.setTabs({
              contextMenu: this.lastKnownGoodContextTabs,
              active: this.lastKnownGoodActive
            }));
          }
        }
      });
  }
}
