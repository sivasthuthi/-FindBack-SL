import { en, type TranslationDict } from './en';
import { ta } from './ta';
import { si } from './si';
import type { WebsiteLang } from '../types';

export const DICTIONARIES: Record<WebsiteLang, TranslationDict> = { en, ta, si };

export function detectBrowserLang(): WebsiteLang {
  try {
    const saved = localStorage.getItem('fbsl_lang');
    if (saved === 'en' || saved === 'ta' || saved === 'si') return saved;
  } catch {
    // Ignore storage errors
  }
  if (typeof navigator !== 'undefined') {
    const lang = (navigator.language || '').toLowerCase();
    if (lang.startsWith('ta')) return 'ta';
    if (lang.startsWith('si')) return 'si';
  }
  return 'en';
}

export function getDict(lang: WebsiteLang): TranslationDict {
  return DICTIONARIES[lang] || en;
}
