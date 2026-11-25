export type PanePlatform = 'apple' | 'other';
export type PaneTheme = 'light' | 'dark' | 'hc-light' | 'hc-dark';
export type PaneThemePreference = PaneTheme | 'system';

/** True on macOS, iOS and iPadOS, where Pane uses the system font instead of Geist. */
export function detectPlatform(): PanePlatform {
  if (typeof navigator === 'undefined') return 'other';
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  const p = nav.userAgentData?.platform || nav.platform || nav.userAgent || '';
  return /mac|iphone|ipad|ipod|ios/i.test(p) ? 'apple' : 'other';
}

/** Sets data-platform on <html>, which switches the type families. Safe to call more than once. */
export function applyPlatform(root: HTMLElement | undefined = typeof document !== 'undefined' ? document.documentElement : undefined) {
  if (root) root.dataset.platform = detectPlatform();
}

/** Resolves "system" from the OS appearance and contrast settings. */
export function resolveTheme(pref: PaneThemePreference): PaneTheme {
  if (pref !== 'system') return pref;
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const more = window.matchMedia('(prefers-contrast: more)').matches;
  return more ? (dark ? 'hc-dark' : 'hc-light') : dark ? 'dark' : 'light';
}

/** Sets data-theme on <html>. Theme lives on the root so menus, popovers and dialogs, which render at the end of <body>, inherit it. */
export function applyTheme(theme: PaneTheme, root: HTMLElement | undefined = typeof document !== 'undefined' ? document.documentElement : undefined) {
  if (root) root.dataset.theme = theme;
}

/**
 * A one-line script for <head> that sets platform and theme before first paint, so nothing flashes.
 * Inline it with dangerouslySetInnerHTML or paste its output into index.html.
 */
export function themeScript(pref: PaneThemePreference = 'system'): string {
  return (
    "(function(){var d=document.documentElement,n=navigator,p=(n.userAgentData&&n.userAgentData.platform)||n.platform||n.userAgent||'';" +
    "d.dataset.platform=/mac|iphone|ipad|ipod|ios/i.test(p)?'apple':'other';var t=" +
    JSON.stringify(pref) +
    ";if(t==='system'){var m=function(q){return window.matchMedia&&matchMedia(q).matches},k=m('(prefers-color-scheme: dark)'),c=m('(prefers-contrast: more)');" +
    "t=c?(k?'hc-dark':'hc-light'):(k?'dark':'light')}d.dataset.theme=t})();"
  );
}
