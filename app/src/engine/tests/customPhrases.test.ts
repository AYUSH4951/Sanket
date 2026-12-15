import { beforeEach, describe, expect, it } from 'vitest';
import { QUICK_PHRASES } from '../../data/phrases';
import { clearCachedAppData } from '../../services/offline/offlineService';
import {
  CUSTOM_PHRASES_STORAGE_KEY,
  addCustomPhrase,
  deleteCustomPhrase,
  derivePhraseLabel,
  loadCustomPhrases,
  sortQuickPhrases,
  togglePinCustomPhrase,
} from '../../services/phrases/customPhrasesService';

describe('customPhrasesService', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('derives concise button labels and throws on empty phrase text', () => {
    expect(derivePhraseLabel('  Please write it down.  ')).toBe(
      'Please write it down.',
    );
    expect(
      derivePhraseLabel(
        'I live at 24 MG Road near the metro station entrance',
      ),
    ).toBe('I live at 24 MG Road near...');
    expect(() => addCustomPhrase([], { text: '   ' })).toThrow();
  });

  it('persists, pins/unpins, sorts, and deletes custom quick phrases', () => {
    const first = addCustomPhrase([], {
      text: 'I have an appointment.',
      pinned: false,
    });
    const second = addCustomPhrase(first.phrases, {
      label: 'Address',
      text: 'I live at 24 MG Road.',
      pinned: true,
      urgent: true,
    });

    const reloaded = loadCustomPhrases();
    expect(reloaded).toHaveLength(2);
    expect(reloaded[0].label).toBe('Address');
    expect(reloaded[0].pinned).toBe(true);
    expect(reloaded[0].urgent).toBe(true);

    const sorted = sortQuickPhrases(reloaded, QUICK_PHRASES);
    expect(sorted[0].id).toBe(second.created.id);
    expect(sorted[1].id).toBe(first.created.id);
    expect(sorted[2].id).toBe(QUICK_PHRASES[0].id);

    const toggled = togglePinCustomPhrase(reloaded, second.created.id);
    const updatedSecond = toggled.find((item) => item.id === second.created.id);
    expect(updatedSecond?.pinned).toBe(false);

    const afterDelete = deleteCustomPhrase(toggled, first.created.id);
    expect(afterDelete).toHaveLength(1);
    expect(loadCustomPhrases()).toHaveLength(1);
  });

  it('clears custom phrases when clearCachedAppData is called', async () => {
    addCustomPhrase([], { text: 'Please write it down.', pinned: true });
    expect(window.localStorage.getItem(CUSTOM_PHRASES_STORAGE_KEY)).not.toBeNull();

    await clearCachedAppData();
    expect(window.localStorage.getItem(CUSTOM_PHRASES_STORAGE_KEY)).toBeNull();
    expect(loadCustomPhrases()).toEqual([]);
  });
});
