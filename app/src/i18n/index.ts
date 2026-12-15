import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import type { LanguageCode } from '../types';
import en from './en.json';
import hi from './hi.json';

export function mapSettingsLanguage(lang: LanguageCode | string): 'en' | 'hi' {
  return lang === 'hi-IN' ? 'hi' : 'en';
}

if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({
    resources: {
      en: { translation: en },
      hi: { translation: hi },
    },
    lng: 'en',
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false,
    },
  });
}

export default i18n;
