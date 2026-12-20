type NavigatorWithUAData = Navigator & {userAgentData?: {mobile: boolean}};

const MOBILE_UA = /Mobi|iPhone|iPod|Android.+Mobile|Windows Phone|IEMobile|BlackBerry|BB10|Opera Mini/i;

/**
 * Whether the device is a phone (tablets are not mobile), matching what ngx-device-detector's
 * isMobile() was used for here, without its ~43K of device regex tables in the initial bundle.
 */
export const isMobileDevice = (nav: NavigatorWithUAData = navigator): boolean => {
  // Chromium-based browsers report this directly, and it is false for tablets
  if (nav.userAgentData) {
    return nav.userAgentData.mobile;
  }
  const ua = nav.userAgent ?? '';
  // iPadOS 13+ sends a desktop Mac user agent, so a touch-enabled "Mac" is an iPad
  if (/iPad/.test(ua) || (nav.platform?.includes('Mac') && nav.maxTouchPoints > 1)) {
    return false;
  }
  return MOBILE_UA.test(ua);
};
