import { appState, triggerRender } from './state.js';
import { $ } from './utils.js';
import { tr } from './i18n.js';

let afterThemeApplyHook = () => {};

export function setAfterThemeApply(fn) {
  afterThemeApplyHook = fn;
}

export function applyTheme(theme) {
  document.body.classList.toggle('dark-mode', theme === 'dark');
  const dark = theme === 'dark';
  if ($('themeToggle')) {
    $('themeToggle').setAttribute('aria-pressed', String(dark));
    $('themeToggleText').textContent = tr(dark ? 'Light mode' : 'Dark mode');
    $('themeToggleIcon').textContent = dark ? '☀' : '☾';
  }
  afterThemeApplyHook(dark);
}

export function toggleTheme() {
  const next = document.body.classList.contains('dark-mode') ? 'light' : 'dark';
  localStorage.setItem(appState.themeKey, next);
  applyTheme(next);
  if (appState.cloudReady) triggerRender();
}

export function initTheme() {
  $('themeToggle').addEventListener('click', toggleTheme);
}
