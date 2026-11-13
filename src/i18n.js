import { useSyncExternalStore } from 'react';
import { translate, resolveLanguage, languageTag } from '../core/i18n.mjs';
const listeners = new Set();
let language = 'uk';
try {language = resolveLanguage(localStorage.getItem('leleka-language'));} catch {/* Storage is optional. */}
document.documentElement.lang = language;
export const getLanguage = () => language;
export const localeTag = () => languageTag(language);
export const t = (text, values) => translate(text, language, values);
export function setLanguage(value) {
  const next = resolveLanguage(value);
  document.documentElement.lang = next;
  try {localStorage.setItem('leleka-language', next);} catch {/* Account preference still synchronizes. */}
  if (next === language) return;
  language = next;listeners.forEach((listener) => listener());
}
const subscribe = (listener) => {listeners.add(listener);return () => listeners.delete(listener);};
export const useLocale = () => useSyncExternalStore(subscribe, getLanguage, () => 'uk');
