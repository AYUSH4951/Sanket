import { describe, it, expect, beforeEach } from 'vitest';
import {
  DEFAULT_SETTINGS,
  SCHEMA_VERSION,
  STORAGE_KEY,
  getSettings,
  updateSettings,
} from '../core/storage.js';

describe('core/storage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns defaults when storage is empty', () => {
    const settings = getSettings();
    expect(settings).toEqual(DEFAULT_SETTINGS);
    expect(settings.schemaVersion).toBe(SCHEMA_VERSION);
    expect(settings.enabledSounds).not.toBe(DEFAULT_SETTINGS.enabledSounds);
  });

  it('merges partial patches via updateSettings', () => {
    const updated = updateSettings({ theme: 'dark', textScale: 1.25 });
    expect(updated).toEqual({
      ...DEFAULT_SETTINGS,
      theme: 'dark',
      textScale: 1.25,
      schemaVersion: SCHEMA_VERSION,
    });
    expect(getSettings()).toEqual(updated);
  });

  it('falls back safely when storage contains corrupt JSON or unavailable storage', () => {
    localStorage.setItem(STORAGE_KEY, '{not-valid-json');
    expect(getSettings()).toEqual(DEFAULT_SETTINGS);

    const throwingStorage = {
      getItem() {
        throw new Error('SecurityError');
      },
      setItem() {
        throw new Error('QuotaExceededError');
      },
    };
    expect(getSettings(throwingStorage)).toEqual(DEFAULT_SETTINGS);
    expect(updateSettings({ lang: 'hi-IN' }, throwingStorage)).toEqual({
      ...DEFAULT_SETTINGS,
      lang: 'hi-IN',
    });
  });

  it('migrates legacy unversioned or older schema objects', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ schemaVersion: 0, lang: 'hi-IN', theme: 'high-contrast' })
    );

    const migrated = getSettings();
    expect(migrated).toEqual({
      ...DEFAULT_SETTINGS,
      lang: 'hi-IN',
      theme: 'high-contrast',
      schemaVersion: SCHEMA_VERSION,
    });

    const persisted = JSON.parse(localStorage.getItem(STORAGE_KEY));
    expect(persisted.schemaVersion).toBe(SCHEMA_VERSION);
  });
});
