import type { LanguageCode } from '../types';

/**
 * Display-only Hindi mapping for sign words coming from the ML model.
 * Keys are lowercase English glosses used by the ASL/ISL pipelines.
 * Unknown words fall back to the original label.
 */
export const SIGN_WORD_HI: Record<string, string> = {
  hello: 'नमस्ते',
  thankyou: 'धन्यवाद',
  'thank you': 'धन्यवाद',
  thanks: 'धन्यवाद',
  please: 'कृपया',
  water: 'पानी',
  sick: 'बीमार',
  mom: 'मां',
  callonphone: 'फ़ोन पर बात',
  phone: 'फ़ोन',
  go: 'जाओ',
  home: 'घर',
  where: 'कहां',
  finish: 'पूरा हुआ',
  book: 'किताब',
  help: 'मदद',
  doctor: 'डॉक्टर',
};

export function translateSignWord(
  label: string,
  language: LanguageCode | string,
): string {
  if (language !== 'hi-IN') return label;
  const normalized = label.trim().toLowerCase();
  return SIGN_WORD_HI[normalized] ?? label;
}
