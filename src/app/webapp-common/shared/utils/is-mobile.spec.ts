import {isMobileDevice} from './is-mobile';

const nav = (userAgent: string, extra: Partial<Navigator> & {userAgentData?: {mobile: boolean}} = {}) =>
  ({userAgent, platform: '', maxTouchPoints: 0, ...extra}) as Navigator;

describe('isMobileDevice', () => {
  it('trusts userAgentData when the browser provides it', () => {
    expect(isMobileDevice(nav('anything', {userAgentData: {mobile: true}}))).toBe(true);
    expect(isMobileDevice(nav('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) Mobile/15E148', {userAgentData: {mobile: false}}))).toBe(false);
  });

  it.each([
    ['iPhone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'],
    ['Android phone', 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36'],
    ['Firefox Android phone', 'Mozilla/5.0 (Android 14; Mobile; rv:127.0) Gecko/127.0 Firefox/127.0'],
    ['Windows Phone', 'Mozilla/5.0 (Windows Phone 10.0; Android 6.0.1; Microsoft; Lumia 950) AppleWebKit/537.36 Edge/15.14977'],
  ])('detects a %s as mobile', (_, ua) => {
    expect(isMobileDevice(nav(ua))).toBe(true);
  });

  it.each([
    ['iPad', 'Mozilla/5.0 (iPad; CPU OS 12_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/12.1 Mobile/15E148 Safari/604.1'],
    ['Android tablet', 'Mozilla/5.0 (Linux; Android 13; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'],
    ['Firefox Android tablet', 'Mozilla/5.0 (Android 14; Tablet; rv:127.0) Gecko/127.0 Firefox/127.0'],
    ['desktop Chrome', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'],
    ['desktop Safari', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15'],
  ])('does not treat a %s as mobile', (_, ua) => {
    expect(isMobileDevice(nav(ua))).toBe(false);
  });

  it('treats a touch-enabled Mac (iPadOS desktop user agent) as a tablet', () => {
    const ua = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15';
    expect(isMobileDevice(nav(ua, {platform: 'MacIntel', maxTouchPoints: 5}))).toBe(false);
  });
});
