import { localeTag } from './i18n.js';
import { t } from "./i18n.js";
import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export function Modal({ title, children, onClose, wide = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    ref.current.showModal();
    return () => {if (previous instanceof HTMLElement) previous.focus();};
  }, []);
  return <dialog className={`modal ${wide ? 'wide' : ''}`} ref={ref} onCancel={onClose} onClick={(event) => {if (event.target === event.currentTarget) onClose();}}>
    <div className="modal-heading"><h2>{title}</h2><button className="icon-button" aria-label={t("Закрити")} onClick={onClose}><X size={20} /></button></div>
    {children}
  </dialog>;
}
export function Button({ children, primary = false, className = '', ...props }) {
  return <button className={`${primary ? 'primary-button' : 'button'} ${className}`} {...props}>{children}</button>;
}
export function AutoTextarea({ value, className = '', ...props }) {
  const ref = useRef(null);
  useEffect(() => {
    const resize = () => {const el = ref.current;if (el) {el.style.height = '0px';el.style.height = `${Math.max(el.scrollHeight, 30)}px`;}};
    resize();document.fonts?.ready.then(resize);document.fonts?.addEventListener('loadingdone', resize);
    return () => document.fonts?.removeEventListener('loadingdone', resize);
  }, [value]);
  return <textarea ref={ref} className={`auto-textarea ${className}`} rows={1} value={value} {...props} />;
}
export const prettyDate = (date, options) => new Date(date?.length === 10 ? `${date}T12:00:00` : date).toLocaleDateString(localeTag(), options ?? { day: 'numeric', month: 'long', year: 'numeric' });
export const shortTime = (date) => new Date(date).toLocaleTimeString(localeTag(), { hour: '2-digit', minute: '2-digit' });
export function download(content, name, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');a.href = url;a.download = name;a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
