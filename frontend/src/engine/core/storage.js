/**
 * Versioned localStorage settings store with safe fallback for unavailable
 * or corrupt storage.
 */

export const STORAGE_KEY = 'sanket.settings';
export const SCHEMA_VERSION = 1;

/** @type {Readonly<{ enabledSounds: string[], lang: string, theme: string, textScale: number, schemaVersion: number }>} */
export const DEFAULT_SETTINGS = Object.freeze({
  enabledSounds: ['doorbell', 'alarm', 'knock'],
  lang: 'en-IN',
  theme: 'system',
  textScale: 1,
  schemaVersion: SCHEMA_VERSION,
});

function cloneDefaults() {
  return {
    ...DEFAULT_SETTINGS,
    enabledSounds: [...DEFAULT_SETTINGS.enabledSounds],
  };
}

function getStorage(storageArg) {
  if (storageArg !== undefined) return storageArg;
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function sanitizeAndMigrate(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return cloneDefaults();
  }

  const base = cloneDefaults();
  if (Array.isArray(raw.enabledSounds)) {
    base.enabledSounds = raw.enabledSounds.filter((s) => typeof s === 'string');
  }
  if (typeof raw.lang === 'string' && raw.lang.length > 0) {
    base.lang = raw.lang;
  }
  if (typeof raw.theme === 'string' && raw.theme.length > 0) {
    base.theme = raw.theme;
  }
  if (typeof raw.textScale === 'number' && Number.isFinite(raw.textScale) && raw.textScale > 0) {
    base.textScale = raw.textScale;
  }
  base.schemaVersion = SCHEMA_VERSION;
  return base;
}

/**
 * Read current settings, migrating older schemas and falling back safely
 * when storage is unavailable or corrupt.
 * @param {Storage|null} [storageArg] Optional Storage override for testing
 * @returns {{ enabledSounds: string[], lang: string, theme: string, textScale: number, schemaVersion: number }}
 */
export function getSettings(storageArg) {
  const storage = getStorage(storageArg);
  if (!storage) return cloneDefaults();

  try {
    const rawText = storage.getItem(STORAGE_KEY);
    if (!rawText) return cloneDefaults();
    const parsed = JSON.parse(rawText);
    const migrated = sanitizeAndMigrate(parsed);

    if (!parsed || typeof parsed !== 'object' || parsed.schemaVersion !== SCHEMA_VERSION) {
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify(migrated));
      } catch {
        // Ignore write errors during read migration
      }
    }
    return migrated;
  } catch {
    return cloneDefaults();
  }
}

/**
 * Merge a partial settings patch into current settings and persist.
 * @param {Partial<{ enabledSounds: string[], lang: string, theme: string, textScale: number }>} patch
 * @param {Storage|null} [storageArg] Optional Storage override for testing
 * @returns {{ enabledSounds: string[], lang: string, theme: string, textScale: number, schemaVersion: number }}
 */
export function updateSettings(patch, storageArg) {
  const current = getSettings(storageArg);
  const next = sanitizeAndMigrate({
    ...current,
    ...(patch && typeof patch === 'object' ? patch : {}),
    schemaVersion: SCHEMA_VERSION,
  });

  const storage = getStorage(storageArg);
  if (storage) {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Fall back to returning in-memory object when storage write fails
    }
  }
  return next;
}
