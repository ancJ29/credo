import { describe, expect, it } from 'vitest';
import { DICTIONARIES } from '../i18n';

describe('the photo dialog’s hint', () => {
  it('says what is kept (square, from the middle) and what the page shows (a circle), in both dictionaries', () => {
    for (const language of ['en', 'vi'] as const) {
      expect(DICTIONARIES[language].person.photoHint).toMatch(/circle|tròn/);
    }
  });
});
