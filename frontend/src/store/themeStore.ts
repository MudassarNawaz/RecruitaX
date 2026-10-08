import { create } from 'zustand';

export type Theme = 'dark' | 'light';
const key = 'recruitax-theme';
const readTheme = (): Theme => {
  try { return localStorage.getItem(key) === 'light' ? 'light' : 'dark'; }
  catch { return 'dark'; }
};
const apply = (theme: Theme) => {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
};
const initial = readTheme();
apply(initial);
export const useThemeStore = create<{ theme: Theme; toggle: () => void }>((set, get) => ({
  theme: initial,
  toggle: () => {
    const theme = get().theme === 'dark' ? 'light' : 'dark';
    apply(theme);
    try { localStorage.setItem(key, theme); } catch { /* private browsing */ }
    set({ theme });
  },
}));
window.addEventListener('storage', (event) => {
  if (event.key === key) {
    const theme = readTheme();
    apply(theme);
    useThemeStore.setState({ theme });
  }
});
