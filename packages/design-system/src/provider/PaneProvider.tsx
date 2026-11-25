import * as React from 'react';
import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip';
import { Toaster } from '../organisms/toast.js';
import { applyPlatform, applyTheme, resolveTheme, type PaneThemePreference } from './platform.js';

export interface PaneProviderProps {
  /** light · dark · hc-light · hc-dark, or system (default) to follow the OS appearance and contrast settings live. */
  theme?: PaneThemePreference;
  /** Mount the Toaster so toast() works anywhere (default true). */
  toaster?: boolean;
  children?: React.ReactNode;
}

/**
 * Wrap the app once. Sets the theme and platform on <html> (the platform picks SF on Apple devices
 * and Geist elsewhere), shares one tooltip delay across the app and mounts the Toaster.
 */
export function PaneProvider({ theme = 'system', toaster = true, children }: PaneProviderProps) {
  React.useEffect(() => {
    applyPlatform();
  }, []);
  React.useEffect(() => {
    applyTheme(resolveTheme(theme));
    if (theme !== 'system' || typeof window === 'undefined' || !window.matchMedia) return;
    const queries = ['(prefers-color-scheme: dark)', '(prefers-contrast: more)'].map((q) => window.matchMedia(q));
    const update = () => applyTheme(resolveTheme('system'));
    queries.forEach((q) => q.addEventListener('change', update));
    return () => queries.forEach((q) => q.removeEventListener('change', update));
  }, [theme]);
  return (
    <BaseTooltip.Provider delay={600}>
      {children}
      {toaster && <Toaster />}
    </BaseTooltip.Provider>
  );
}
