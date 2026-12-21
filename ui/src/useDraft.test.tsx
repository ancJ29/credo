import type { TenantConfig } from '@credo/shared';
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useDraft } from './useDraft';

const stored: TenantConfig = {
  name: 'Quần áo sỉ Thanh Hằng',
  colour: '#2f7d6d',
  whiteHeader: false,
  whiteMenu: false,
  menuIcons: true,
  languages: ['vi'],
  defaultLanguage: 'vi',
  formattedName: '',
  description: '',
};

describe('the draft follows the stored settings', () => {
  it('takes a setting another session gave, and one it took away, where this person has not touched it', () => {
    const { result, rerender } = renderHook(({ config }) => useDraft(config, null, null), {
      initialProps: { config: stored },
    });

    rerender({ config: { ...stored, markLetters: 'TH' } });
    expect(result.current[0].markLetters).toBe('TH');

    rerender({ config: stored });
    expect(result.current[0].markLetters).toBeUndefined();
    expect('markLetters' in result.current[0] && result.current[0].markLetters).toBeFalsy();
  });
});
