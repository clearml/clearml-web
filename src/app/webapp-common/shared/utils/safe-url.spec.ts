import {vi} from 'vitest';
import {clickLinkSafely, isSafeNavigationUrl, openUrlSafely, safeNavigationUrl} from './safe-url';

const TAB = String.fromCharCode(9);
const NEWLINE = String.fromCharCode(10);
const NUL = String.fromCharCode(0);

describe('safeNavigationUrl', () => {
  it.each([
    'https://files.example.com/model.pt',
    'http://localhost:27878/tmp/model.pt',
    'HTTPS://EXAMPLE.COM/x',
    '/projects/*/models/m-1',
    'projects/p1/models/m-1',
    '//cdn.example.com/x',
    '?a=1',
    's3://bucket/key/model.pt',
    'gs://bucket/key/model.pt',
    'azure://account.blob.core.windows.net/container/model.pt',
    'file:///tmp/model.pt',
    'blob:http://localhost/0b5c3f1e',
    'about:blank'
  ])('allows %s and returns it unchanged', url => {
    expect(safeNavigationUrl(url)).toBe(url);
    expect(isSafeNavigationUrl(url)).toBe(true);
  });

  it.each([
    'javascript:alert(document.domain)',
    'JaVaScRiPt:alert(1)',
    ' javascript:alert(1)',
    `${NEWLINE}javascript:alert(1)`,
    `${NUL}javascript:alert(1)`,
    `java${TAB}script:alert(1)`,
    `java${NEWLINE}script:alert(1)`,
    'javascript://example.com/%0Aalert(1)',
    'data:text/html,<script>alert(1)</script>',
    'DATA:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
    'vbscript:msgbox(1)',
    'C:\\models\\model.pt',
    'mailto:someone@example.com',
    'http://[',
    ''
  ])('refuses %j', url => {
    expect(safeNavigationUrl(url)).toBeUndefined();
    expect(isSafeNavigationUrl(url)).toBe(false);
  });

  it('refuses missing and non-string values', () => {
    expect(safeNavigationUrl(null)).toBeUndefined();
    expect(safeNavigationUrl(undefined)).toBeUndefined();
    expect(safeNavigationUrl({toString: () => 'https://example.com'} as unknown as string)).toBeUndefined();
  });
});

describe('openUrlSafely', () => {
  afterEach(() => vi.restoreAllMocks());

  it('opens an allowed URL in a new tab without an opener', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    expect(openUrlSafely('https://files.example.com/model.pt')).toBe(true);
    expect(open).toHaveBeenCalledWith('https://files.example.com/model.pt', '_blank', 'noopener');
  });

  it('opens nothing for a javascript: URL', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    expect(openUrlSafely('javascript:alert(document.domain)')).toBe(false);
    expect(open).not.toHaveBeenCalled();
  });
});

describe('clickLinkSafely', () => {
  afterEach(() => vi.restoreAllMocks());

  it('clicks an anchor for an allowed URL', () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    expect(clickLinkSafely('https://files.example.com/model.pt', {download: 'model.pt'})).toBe(true);
    const clicked = click.mock.contexts[0] as HTMLAnchorElement;
    expect(clicked.href).toBe('https://files.example.com/model.pt');
    expect(clicked.target).toBe('_blank');
    expect(clicked.rel).toBe('noopener');
    expect(clicked.download).toBe('model.pt');
  });

  it('clicks nothing for a javascript: or data: URL', () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    expect(clickLinkSafely('javascript:alert(1)')).toBe(false);
    expect(clickLinkSafely('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(click).not.toHaveBeenCalled();
  });
});
