import { describe, it, expect } from 'vitest';
import { buildAslSentence } from '../ml/aslSentenceBuilder.ts';

describe('ml/aslSentenceBuilder', () => {
  it('builds all 12-word demo sentences accurately', () => {
    expect(buildAslSentence(['hello'])).toBe('Hello.');
    expect(buildAslSentence(['thankyou'])).toBe('Thank you.');
    expect(buildAslSentence(['hello', 'thankyou'])).toBe('Hello, thank you.');
    expect(buildAslSentence(['please', 'water'])).toBe('Water, please.');
    expect(buildAslSentence(['water', 'please'])).toBe('Water, please.');
    expect(buildAslSentence(['sick'])).toBe('I am sick.');
    expect(buildAslSentence(['mom', 'sick'])).toBe('Mom is sick.');
    expect(buildAslSentence(['please', 'callonphone', 'mom'])).toBe('Please call mom.');
    expect(buildAslSentence(['please', 'callonphone'])).toBe('Please call.');
    expect(buildAslSentence(['callonphone', 'mom'])).toBe('Call mom.');
    expect(buildAslSentence(['where', 'go'])).toBe('Where are you going?');
    expect(buildAslSentence(['mom', 'go', 'home'])).toBe('Mom is going home.');
    expect(buildAslSentence(['go', 'home'])).toBe('I am going home.');
    expect(buildAslSentence(['finish', 'book'])).toBe('I finished a book.');
    expect(buildAslSentence(['finish'])).toBe('I am finished.');
  });

  it('handles pronouns, requests, questions, and repeats', () => {
    expect(buildAslSentence(['minemy', 'hungry'])).toBe('I am hungry.');
    expect(buildAslSentence(['tomorrow', 'hesheit', 'go', 'store'])).toBe(
      'Tomorrow he/she will go to the store.',
    );
    expect(buildAslSentence(['minemy', 'thirsty', 'water', 'please'])).toBe(
      'I am thirsty. Water, please.',
    );
    expect(buildAslSentence(['hello', 'hello', 'thankyou'])).toBe('Hello, thank you.');
  });
});
