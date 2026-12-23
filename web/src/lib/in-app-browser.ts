const IN_APP = /Instagram|FBAN|FBAV|FB_IAB|musical_ly|BytedanceWebview|TikTok/i;

/**
 * True dentro del navegador interno de Instagram, Facebook o TikTok. Google
 * no permite entrar desde ahí (error disallowed_useragent).
 */
export function isInAppBrowser(): boolean {
  return IN_APP.test(navigator.userAgent);
}
