import { describe, expect, it } from 'vitest';
import {
  clientSettingsShownConflictSchema,
  clientSettingsShownReplySchema,
  clientSettingsShownRoute,
  saveClientSettingsShownRequestSchema,
} from './settings-shown';

const ALL = { branding: true, languages: true, staff: true };
const TAG = 'a'.repeat(64);

describe('The groups shown, as the operator sets them', () => {
  it('1: has the operator’s route by the client’s code', () => {
    expect(clientSettingsShownRoute('acme-vn')).toBe(
      '/api/operator/clients/acme-vn/settings-shown',
    );
  });

  it('2: reads the groups with the tag, none before the first save', () => {
    expect(clientSettingsShownReplySchema.safeParse({ shown: ALL, version: null }).success).toBe(
      true,
    );
    expect(clientSettingsShownReplySchema.safeParse({ shown: ALL }).success).toBe(false);
  });

  it('3: saves the groups over a tag read, or none', () => {
    const none = { branding: false, languages: false, staff: false };
    expect(
      saveClientSettingsShownRequestSchema.safeParse({ shown: none, version: null }).success,
    ).toBe(true);
    expect(
      saveClientSettingsShownRequestSchema.safeParse({ shown: ALL, version: TAG }).success,
    ).toBe(true);
    expect(
      saveClientSettingsShownRequestSchema.safeParse({ shown: ALL, version: 'nope' }).success,
    ).toBe(false);
  });

  it('4: holds the groups now in a conflict', () => {
    expect(
      clientSettingsShownConflictSchema.safeParse({
        error: 'newer',
        current: { shown: ALL, version: TAG },
      }).success,
    ).toBe(true);
  });
});
