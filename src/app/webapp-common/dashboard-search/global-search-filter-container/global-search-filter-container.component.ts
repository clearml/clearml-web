import {Component, computed, inject, input} from '@angular/core';
import {User} from '~/business-logic/model/users/user';
import {
  GlobalSearchFilterComponent
} from '@common/dashboard-search/global-search-filter/global-search-filter.component';
import {selectAllProjectsUsers} from '@common/core/reducers/projects.reducer';
import {Store} from '@ngrx/store';
import {getAllSystemProjects} from '@common/core/actions/projects.actions';
import {
  clearSearchResults,
  getTagsOptionsForSearch,
  searchTableFilterChanged
} from '@common/dashboard-search/dashboard-search.actions';
import {selectTabFilters, selectSearchTags} from '@common/dashboard-search/dashboard-search.reducer';
import {Router} from '@angular/router';
import {selectCurrentUser} from '@common/core/reducers/users-reducer';

@Component({
  selector: 'sm-global-search-filter-container',
  imports: [
    GlobalSearchFilterComponent
  ],
  templateUrl: './global-search-filter-container.component.html',
  styleUrl: './global-search-filter-container.component.scss'
})
export class GlobalSearchFilterContainerComponent {
  private store = inject(Store);
  protected router = inject(Router);
  protected tags = this.store.selectSignal(selectSearchTags);
  private workspaceUsers = this.store.selectSignal(selectAllProjectsUsers);
  // The workspace user list is built from task/model ownership, which says nothing about
  // who owns an app. A tab whose entities have their own notion of "user" overrides it.
  protected userOptions = computed(() => this.usersOverride() ?? this.workspaceUsers());
  protected currentUser = this.store.selectSignal(selectCurrentUser);
  protected filters = this.store.selectSignal(selectTabFilters);
  statusOptions= input<string[]>()
  typeOptions= input<string[]>()
  categoryOptions= input<string[]>([])
  usersOverride= input<User[]>(null)
  showUserFilter= input<boolean>()
  showTagsFilter= input<boolean>(true)
  statusOptionsLabels = input<Record<string, string>>();
  isFiltered = input<boolean>()


  constructor() {
    this.store.dispatch(getAllSystemProjects({}));
  }
  filterChanged({col, value, matchMode}: { col: string; value: any; matchMode?: string }) {
    this.store.dispatch(clearSearchResults());
    this.store.dispatch(searchTableFilterChanged({
      filter: {
        col: col,
        value,
        filterMatchMode: (matchMode ===  'AND' ? 'AND' : undefined)
      }
    }));
  }
  resetFilters() {
    this.router.navigate([], {
      queryParams: { gsfilter: ''},
      queryParamsHandling: 'merge'
    });
  }
  tagsMenuOpened(){
    this.store.dispatch(getTagsOptionsForSearch());
  }

}
