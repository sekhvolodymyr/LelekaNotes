import { t } from "./i18n.js";
import { createContext, useContext } from 'react';
export const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);
export async function authRequest(path, body = {}) {
  const response = await fetch(`/api/auth/${path}`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Leleka-Request': '1' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.error || t("Не вдалося виконати дію."));
    error.code = data.code;error.status = response.status;
    throw error;
  }
  return data;
}
