// URLs taken from user-written data (model URIs, artifact URIs, debug sample URLs, task runtime endpoints...)
// may only be opened, navigated to or framed when they use one of these schemes. javascript:, data:, vbscript:
// and any unknown scheme are refused: navigating to them runs script in the app's origin.
// Parsing with URL (not a regex) strips leading whitespace and tab/newline characters the same way browser
// navigation does, so "java\tscript:" and " javascript:" are caught. Relative URLs resolve against the
// document, so they count as http(s). about: (about:blank) is inert.
const SAFE_PROTOCOLS = new Set(['http:', 'https:', 'blob:', 'file:', 's3:', 'gs:', 'azure:', 'about:']);

export const UNSAFE_URL_MESSAGE = 'This link can\'t be opened: its URL scheme is not supported.';

/** The URL itself when its scheme is allowed, otherwise undefined. The original string is returned, so its encoding is kept. */
export const safeNavigationUrl = (url: string | null | undefined): string | undefined => {
  if (!url || typeof url !== 'string') {
    return undefined;
  }
  try {
    return SAFE_PROTOCOLS.has(new URL(url, document.baseURI).protocol) ? url : undefined;
  } catch {
    return undefined;
  }
};

export const isSafeNavigationUrl = (url: string | null | undefined): boolean => safeNavigationUrl(url) !== undefined;

/** window.open for a URL from user data. Opens nothing and returns false when the scheme is refused. */
export const openUrlSafely = (url: string | null | undefined, target = '_blank'): boolean => {
  const safe = safeNavigationUrl(url);
  if (!safe) {
    return false;
  }
  window.open(safe, target, 'noopener');
  return true;
};

/** Navigates a new anchor to a URL from user data. Clicks nothing and returns false when the scheme is refused. */
export const clickLinkSafely = (url: string | null | undefined, options: {target?: string; download?: string} = {}): boolean => {
  const safe = safeNavigationUrl(url);
  if (!safe) {
    return false;
  }
  const a = document.createElement('a');
  a.href = safe;
  a.target = options.target ?? '_blank';
  a.rel = 'noopener';
  if (options.download !== undefined) {
    a.download = options.download;
  }
  a.click();
  return true;
};
