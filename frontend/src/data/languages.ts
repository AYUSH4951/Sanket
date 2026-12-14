import type { LanguageOption } from '../types';

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  {
    code: 'en-IN',
    name: 'English (India)',
    nameKey: 'languages.enIn',
    nativeName: 'English (IN)',
    ttsLang: 'en-IN',
    speechLang: 'en-IN',
  },
  {
    code: 'hi-IN',
    name: 'Hindi (India)',
    nameKey: 'languages.hiIn',
    nativeName: 'हिन्दी',
    ttsLang: 'hi-IN',
    speechLang: 'hi-IN',
  },
  {
    code: 'en-US',
    name: 'English (US)',
    nameKey: 'languages.enUs',
    nativeName: 'English (US)',
    ttsLang: 'en-US',
    speechLang: 'en-US',
  },
];

export function getLanguageOption(code: string): LanguageOption {
  return (
    SUPPORTED_LANGUAGES.find((lang) => lang.code === code) ??
    SUPPORTED_LANGUAGES[0]
  );
}
