const solid = (id, name, accent, tint, selected) => ({ id, name, kind: 'solid', accent, tint, selected, background: tint });
const gradient = (id, name, accent, tint, selected, end) => ({ id, name, kind: 'gradient', accent, tint, selected, background: `linear-gradient(145deg, ${tint} 0%, ${selected} 48%, ${end} 100%)` });

export const themes = Object.freeze([
  solid('forest', 'Ліс', '#245744', '#f5f7f5', '#e3eee6'),
  solid('ocean', 'Океан', '#235c83', '#f2f7fb', '#deedf8'),
  solid('lavender', 'Лаванда', '#67438c', '#f8f4fb', '#ede3f6'),
  solid('clay', 'Теракота', '#8c452c', '#fcf6f1', '#f6e5da'),
  gradient('dawn', 'Світанок', '#8b415b', '#fff4e8', '#f8e3e9', '#eae4fa'),
  gradient('lagoon', 'Лагуна', '#176568', '#eaf8f2', '#dcf0f1', '#e2eafb'),
  gradient('aurora', 'Аврора', '#59458c', '#f2eafa', '#e5e9fa', '#ddf4ed'),
  gradient('honey', 'Медове сяйво', '#79531f', '#fff8e2', '#f5edcf', '#e3f1df'),
].map(Object.freeze));

export function resolveTheme(id) { return themes.find(theme => theme.id === id) || themes[0]; }

export function themeVariables(theme) {
  return {
    '--green': theme.accent, '--selected': theme.selected, '--sidebar': theme.background,
    '--theme-tint': theme.tint, '--theme-accent': theme.accent, '--theme-background': theme.background,
    '--theme-line': `color-mix(in srgb, ${theme.accent} 18%, white)`,
  };
}
