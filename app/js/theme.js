// app/js/theme.js — the light/dark switch. The chosen theme is stored in localStorage under
// THEME_KEY and written to <html data-theme>, which is the only hook style.css needs; pages call
// initTheme() once, and every button marked [data-theme-toggle] then flips it.
//
// A tiny inline script in each page's <head> applies the stored theme before the CSS paints, so a
// dark-theme visitor never sees a white flash; this module owns the button and the persistence.

export const THEME_KEY = 'nusadata.theme';

// The theme to paint: the stored choice, else what the operating system prefers.
export function preferredTheme() {
  let stored = null;
  try {
    stored = localStorage.getItem(THEME_KEY);
  } catch {
    stored = null;
  }
  if (stored === 'light' || stored === 'dark') return stored;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  for (const button of document.querySelectorAll('[data-theme-toggle]')) {
    const dark = theme === 'dark';
    button.setAttribute('aria-pressed', String(dark));
    button.querySelector('[data-theme-label]')?.replaceChildren(dark ? 'Light theme' : 'Dark theme');
  }
}

export function setTheme(theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* storage disabled: the theme still applies for this page view */
  }
  applyTheme(theme);
}

// Apply the stored theme and wire every toggle button on the page.
export function initTheme() {
  applyTheme(preferredTheme());
  for (const button of document.querySelectorAll('[data-theme-toggle]')) {
    button.addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      setTheme(next);
    });
  }
}
