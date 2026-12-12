import type { StaffFields } from '@credo/shared';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../tests/render';
import { typeDay } from '../../tests/typeDay';
import { DICTIONARIES } from '../i18n';
import { NO_PERSONAL } from '../personalTexts';
import { PersonalCard } from './personalFields';

const words = DICTIONARIES.en;
const ON: Required<StaffFields> = {
  personalPhone: true,
  avatar: true,
  email: true,
  qr: true,
  passkey: true,
  shortName: true,
  idCard: true,
  licence: true,
  birthDate: true,
  startDate: true,
  address: true,
};

describe('the personal card’s date boxes', () => {
  it('says at a date box that its day is refused, and passes a typed day on as the day', () => {
    const changes: unknown[] = [];
    draw(
      <PersonalCard
        fields={ON}
        texts={{ ...NO_PERSONAL, birthDate: '1985-01-30' }}
        refused={['birthDate']}
        readOnly={false}
        onChange={(next) => changes.push(next)}
      />,
    );

    expect(screen.getByText(words.fields.invalidDate)).toBeTruthy();
    typeDay(screen.getByLabelText(words.fields.startDate), '2026-03-05');
    expect(changes).toEqual([{ startDate: '2026-03-05' }]);
  });
});
