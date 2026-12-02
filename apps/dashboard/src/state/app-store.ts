import { createHook, Store } from 'bonsai-react';

export type Theme = 'system' | 'light' | 'dark';

const THEME_KEY = 'app.theme';

interface AppState {
  theme: Theme;
}

class AppStore extends Store<AppState> {
  constructor() {
    super({ theme: 'system' });
    try {
      const stored = window.localStorage.getItem(THEME_KEY);
      if (stored === 'light' || stored === 'dark') super.update({ theme: stored });
    } catch {}
  }

  update(updates: Partial<AppState>): void {
    super.update(updates);
    if (updates.theme === undefined) return;
    try {
      if (updates.theme === 'system') window.localStorage.removeItem(THEME_KEY);
      else window.localStorage.setItem(THEME_KEY, updates.theme);
    } catch {}
  }
}

const appStore = new AppStore();

export const useTheme = createHook<Theme, AppState, Theme>(appStore, (state) => state.theme, (theme) => ({ theme }));
