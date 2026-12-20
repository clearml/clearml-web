export const SEARCH_PREFIX = '[SEARCH] ';
export const SEARCH_PAGE_SIZE = 8;

// Tabs backed by a dedicated API that takes no query object (serving / apps): their
// results are matched client-side, so the advanced JSON query has nowhere to go and is
// disabled while such a tab is active.
// Names are matched as plain strings — not every tab exists in every app flavour.
export const QUERYLESS_SEARCH_TABS: string[] = ['endpoints', 'applications'];

// Narrower than the above: tabs with nothing to filter on at all, so the filter drawer
// is disabled too. A queryless tab can still be filtered — apps match their user and
// category facets client-side over the catalog already in the store.
export const FILTERLESS_SEARCH_TABS: string[] = ['endpoints'];

export const EXPERIMENT_SEARCH_ONLY_FIELDS = ['name', 'created', 'status', 'type', 'user.name', 'id', 'company', 'project.name', 'tags', 'last_change'];


