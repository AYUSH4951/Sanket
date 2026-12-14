import type { LanguageCode } from '../types';
import hi from './hi.json';

const SIGN_WORD_HI: Record<string, string> = hi.signWords;

/**
 * Display-only Hindi mapping for sign words coming from the ML model.
 * Lowercase keys live in `hi.json` (`signWords`); unknown words fall back
 * to the original label without altering prediction logic.
 */
export function translateSignWord(
  label: string,
  language: LanguageCode | string,
): string {
  if (language !== 'hi-IN') return label;
  const normalized = label.trim().toLowerCase();
  return SIGN_WORD_HI[normalized] ?? label;
}
