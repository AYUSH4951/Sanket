import { describe, it, expect } from 'vitest';
import en from '../../i18n/en.json';
import hi from '../../i18n/hi.json';
import { mapSettingsLanguage } from '../../i18n/index.ts';

function collectKeysAndCheckValues(
  obj: Record<string, unknown>,
  prefix = '',
): { keys: string[]; emptyKeys: string[] } {
  const keys: string[] = [];
  const emptyKeys: string[] = [];

  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const nested = collectKeysAndCheckValues(v as Record<string, unknown>, path);
      keys.push(...nested.keys);
      emptyKeys.push(...nested.emptyKeys);
    } else {
      keys.push(path);
      if (typeof v !== 'string' || v.trim().length === 0) {
        emptyKeys.push(path);
      }
    }
  }

  return { keys: keys.sort(), emptyKeys };
}

describe('i18n resources', () => {
  it('en.json and hi.json have identical key sets and no empty values', () => {
    const enRes = collectKeysAndCheckValues(en);
    const hiRes = collectKeysAndCheckValues(hi);

    expect(enRes.emptyKeys).toEqual([]);
    expect(hiRes.emptyKeys).toEqual([]);
    expect(hiRes.keys).toEqual(enRes.keys);
  });

  it('maps settings language codes to i18n languages', () => {
    expect(mapSettingsLanguage('hi-IN')).toBe('hi');
    expect(mapSettingsLanguage('en-IN')).toBe('en');
    expect(mapSettingsLanguage('en-US')).toBe('en');
  });
});
