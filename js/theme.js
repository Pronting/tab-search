const defaultTheme = 'dark';

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme ?? defaultTheme;
}

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === 'local' && changes.theme) applyTheme(changes.theme.newValue);
});

export const themePreference = chrome.storage.local.get({ theme: defaultTheme }).then(({ theme }) => {
  applyTheme(theme);
  return theme;
});
