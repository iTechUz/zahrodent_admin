import { StateCreator } from 'zustand';

export const THEME_KEY = 'theme';

const readStoredDark = (): boolean => {
  try {
    return localStorage.getItem(THEME_KEY) === 'dark';
  } catch {
    return false;
  }
};

export interface AppSlice {
  darkMode: boolean;
  toggleDarkMode: () => void;
}

// Persisted in localStorage so the choice survives a page reload (index.html applies it before first paint).
const initialDark = readStoredDark();
if (typeof document !== 'undefined') document.documentElement.classList.toggle('dark', initialDark);

export const createAppSlice: StateCreator<AppSlice> = (set) => ({
  darkMode: initialDark,
  toggleDarkMode: () => set((s) => {
    const next = !s.darkMode;
    document.documentElement.classList.toggle('dark', next);
    try {
      localStorage.setItem(THEME_KEY, next ? 'dark' : 'light');
    } catch {
      /* storage unavailable: the choice just won't persist */
    }
    return { darkMode: next };
  }),
});
