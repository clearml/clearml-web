/**
 * The per-user Home project (DAG-20977): every user's private top-level project, which the server
 * names 'Home' for its owner and 'Home (<owner name>)' for an admin listing other users' Homes, and
 * lists first. Recognized by the server's `home` flag, never by its name. A Home can't be renamed,
 * deleted, moved, merged or archived, and nothing can be created under it - the server refuses with
 * home_project_is_protected - so the UI doesn't offer any of that. Its description may still be
 * edited, and experiments and models move in and out of it as with any project.
 */

export const HOME_PROJECT_ICON = 'al-ico-home';

export const isHomeProject = (project: {home?: boolean} | null | undefined): boolean => !!project?.home;

/**
 * Top-level names the server reserves for Homes (project_name_reserved): 'Home', and 'Home (...)' -
 * how other users' Homes are shown - in any case.
 */
const RESERVED_TOP_LEVEL_NAME = /^home(\s*\(.*)?$/i;

export const isReservedTopLevelProjectName = (name: string | null | undefined): boolean =>
  RESERVED_TOP_LEVEL_NAME.test((name ?? '').trim());

/** How a Home is shown to anyone but its owner (and the agent running its task): 'Home (<owner name>)'. */
const OTHERS_HOME_NAME = /^home\s*\(.+\)$/i;

/**
 * An app instance's `project` argument, as shown (DAG-21115). The launch stores it as the owner named
 * the project - 'Home', their own Home - and it must stay so: the app resolves 'Home' as the owner,
 * and 'Home (...)' is a name the server refuses. To anyone else it reads as the task's project does,
 * 'Home (<owner name>)'. Any other value is shown as stored.
 */
export const homeArgumentAsShown = (value: string, taskProjectName: string | null | undefined): string =>
  /^home$/i.test((value ?? '').trim()) && OTHERS_HOME_NAME.test((taskProjectName ?? '').trim()) ? taskProjectName.trim() : value;
