import { describe, expect, it } from 'vitest';
import { demoId } from './demo';
import {
  clientSettingsShownReplySchema,
  clientSettingsShownRoute,
  saveClientSettingsShownRequestSchema,
} from './settings-shown';

const ALL = { branding: true, languages: true, staff: true };
const TAG = demoId(99);

describe('The groups shown, as the operator sets them', () => {
  it('has the operator’s route by the client’s code', () => {
    expect(clientSettingsShownRoute('acme-vn')).toBe(
      '/api/operator/clients/acme-vn/settings-shown',
    );
  });

  it('reads the groups with the tag, none before the first save', () => {
    expect(clientSettingsShownReplySchema.safeParse({ shown: ALL, version: null }).success).toBe(
      true,
    );
    expect(clientSettingsShownReplySchema.safeParse({ shown: ALL }).success).toBe(false);
  });

  it('saves the groups over a tag read, or none', () => {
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
});
