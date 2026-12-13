import type { QuickPhrase } from '../../types';

export const CUSTOM_PHRASES_STORAGE_KEY = 'sanket.customPhrases.v1';

export interface CreateCustomPhraseInput {
  label?: string;
  text: string;
  urgent?: boolean;
  pinned?: boolean;
  category?: QuickPhrase['category'];
}

function normalizePhrase(raw: unknown): QuickPhrase | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<QuickPhrase>;
  if (typeof candidate.id !== 'string' || !candidate.id.trim()) return null;

  const fallbackText =
    candidate.spokenText?.['en-IN'] ??
    candidate.spokenText?.['en-US'] ??
    candidate.spokenText?.['hi-IN'] ??
    candidate.label;

  if (typeof fallbackText !== 'string' || !fallbackText.trim()) return null;

  const cleanText = fallbackText.trim();
  const cleanLabel =
    typeof candidate.label === 'string' && candidate.label.trim()
      ? candidate.label.trim()
      : derivePhraseLabel(cleanText);

  return {
    id: candidate.id,
    label: cleanLabel,
    spokenText: {
      'en-IN': candidate.spokenText?.['en-IN']?.trim() || cleanText,
      'hi-IN': candidate.spokenText?.['hi-IN']?.trim() || cleanText,
      'en-US': candidate.spokenText?.['en-US']?.trim() || cleanText,
    },
    category:
      candidate.category === 'emergency' ||
      candidate.category === 'medical' ||
      candidate.category === 'daily'
        ? candidate.category
        : 'daily',
    urgent: Boolean(candidate.urgent),
    custom: true,
    pinned: Boolean(candidate.pinned),
    createdAt:
      typeof candidate.createdAt === 'number' && Number.isFinite(candidate.createdAt)
        ? candidate.createdAt
        : 0,
  };
}

export function derivePhraseLabel(text: string): string {
  const compact = text.trim().replace(/\s+/g, ' ');
  if (compact.length <= 28) return compact;
  return `${compact.slice(0, 25).trimEnd()}...`;
}

export function sortQuickPhrases(
  customPhrases: QuickPhrase[],
  builtinPhrases: QuickPhrase[],
): QuickPhrase[] {
  const pinnedCustom = customPhrases
    .filter((phrase) => phrase.pinned)
    .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));

  const unpinnedCustom = customPhrases
    .filter((phrase) => !phrase.pinned)
    .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));

  return [...pinnedCustom, ...unpinnedCustom, ...builtinPhrases];
}

export function loadCustomPhrases(): QuickPhrase[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_PHRASES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(normalizePhrase)
      .filter((item): item is QuickPhrase => item !== null);
  } catch {
    return [];
  }
}

export function saveCustomPhrases(phrases: QuickPhrase[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      CUSTOM_PHRASES_STORAGE_KEY,
      JSON.stringify(phrases),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function addCustomPhrase(
  existing: QuickPhrase[],
  input: CreateCustomPhraseInput,
): { phrases: QuickPhrase[]; created: QuickPhrase } {
  const cleanText = input.text.trim();
  if (!cleanText) {
    throw new Error('Phrase text cannot be empty.');
  }

  const label = input.label?.trim() || derivePhraseLabel(cleanText);
  const created: QuickPhrase = {
    id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    label,
    spokenText: {
      'en-IN': cleanText,
      'hi-IN': cleanText,
      'en-US': cleanText,
    },
    category: input.category ?? (input.urgent ? 'emergency' : 'daily'),
    urgent: Boolean(input.urgent),
    custom: true,
    pinned: input.pinned ?? true,
    createdAt: Date.now(),
  };

  const phrases = [created, ...existing];
  saveCustomPhrases(phrases);
  return { phrases, created };
}

export function togglePinCustomPhrase(
  existing: QuickPhrase[],
  id: string,
): QuickPhrase[] {
  const phrases = existing.map((phrase) =>
    phrase.id === id ? { ...phrase, pinned: !phrase.pinned } : phrase,
  );
  saveCustomPhrases(phrases);
  return phrases;
}

export function deleteCustomPhrase(
  existing: QuickPhrase[],
  id: string,
): QuickPhrase[] {
  const phrases = existing.filter((phrase) => phrase.id !== id);
  saveCustomPhrases(phrases);
  return phrases;
}
