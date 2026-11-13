import { EN } from './translations.mjs';
export const resolveLanguage = language => language === 'en' ? 'en' : 'uk';
export const languageTag = language => resolveLanguage(language) === 'en' ? 'en-US' : 'uk-UA';
const reverse = new Map(Object.entries(EN).map(([key, value]) => [value, key]));
const patterns = Object.entries(EN).filter(([key]) => /\{\d+\}/.test(key)).map(([key, value]) => {
  const pattern = text => new RegExp('^' + text.split(/(\{\d+\})/).map(part => /^\{\d+\}$/.test(part) ? '([\\s\\S]*?)' : part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('') + '$');
  return { key, value, uk: pattern(key), en: pattern(value) };
});
export function translate(text, language = 'uk', values = []) {
  if (typeof text !== 'string') return text;
  let translated = text;
  if (resolveLanguage(language) === 'en') {
    translated = Object.hasOwn(EN, text) ? EN[text] : undefined;
    if (translated === undefined && text.trim() !== text && Object.hasOwn(EN, text.trim())) translated = text.replace(text.trim(), EN[text.trim()]);
    if (translated === undefined) {
      for (const item of patterns) { const match = text.match(item.uk); if (match) { translated = item.value.replace(/\{(\d+)\}/g, (_, index) => match[Number(index) + 1] ?? ''); break; } }
    }
  } else if (reverse.has(text)) translated = reverse.get(text);
  else for (const item of patterns) { const match = text.match(item.en); if (match) { translated = item.key.replace(/\{(\d+)\}/g, (_, index) => match[Number(index) + 1] ?? ''); break; } }
  return (translated ?? text).replace(/\{(\d+)\}/g, (placeholder, index) => index < values.length ? String(values[index]) : placeholder);
}
