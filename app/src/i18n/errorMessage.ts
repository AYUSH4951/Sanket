import type { TFunction } from 'i18next';
import i18n from './index';

/**
 * Translate a service error or i18n error key when known, falling back cleanly
 * for external or unexpected runtime error strings.
 */
export function resolveServiceError(
  t: TFunction,
  errOrMsg: unknown,
  fallbackKey: string,
): string {
  const raw =
    errOrMsg instanceof Error
      ? errOrMsg.message
      : typeof errOrMsg === 'string'
        ? errOrMsg
        : '';
  if (!raw) return t(fallbackKey);
  if (i18n.exists(raw)) return t(raw);
  if (/not reachable/i.test(raw)) return t('errors.sign.serverUnreachable');
  return raw;
}
