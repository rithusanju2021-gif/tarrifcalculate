import { create } from 'zustand';

function getInitialTheme() {
  try {
    const saved = localStorage.getItem('rtt_theme');
    if (saved === 'light' || saved === 'dark') return saved;
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
      return 'light';
    }
  } catch {
    // ignore
  }
  return 'light'; // Clean bright travel-business default, with instant dark toggle
}

const initialTheme = getInitialTheme();
if (typeof document !== 'undefined') {
  document.documentElement.setAttribute('data-theme', initialTheme);
}

export const useThemeStore = create((set, get) => ({
  theme: initialTheme,

  toggleTheme: () => {
    const nextTheme = get().theme === 'dark' ? 'light' : 'dark';
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', nextTheme);
    }
    try {
      localStorage.setItem('rtt_theme', nextTheme);
    } catch {
      // ignore
    }
    set({ theme: nextTheme });
  },

  setTheme: (newTheme) => {
    if (newTheme !== 'dark' && newTheme !== 'light') return;
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', newTheme);
    }
    try {
      localStorage.setItem('rtt_theme', newTheme);
    } catch {
      // ignore
    }
    set({ theme: newTheme });
  },
}));
