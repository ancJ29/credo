import type { EmployeeDoc } from '@credo/shared';
import { DEMO_EMPLOYEES, DEMO_STAFF_SETUP } from '@credo/shared/demo';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { PersonSignIn } from './PersonSignIn';

const words = DICTIONARIES.en;
const employee = { ...DEMO_EMPLOYEES[1], email: 'hung@minh-phat.example' };
const said = (key: 'signInReadyEmail' | 'signInReadyEmailOnly') =>
  words.person[key].replace('{{code}}', employee.code).replace('{{email}}', employee.email);

describe('how a person signs in', () => {
  it.each([
    [false, 'signInReadyEmail'],
    [true, 'signInReadyEmailOnly'],
  ] as const)('names the code only while the sign-in by code is on (off: %s)', (codeOff, key) => {
    draw(
      <PersonSignIn
        doc={{ employee } as unknown as EmployeeDoc}
        setup={{ ...DEMO_STAFF_SETUP, fields: { ...DEMO_STAFF_SETUP.fields!, email: true } }}
        ready
        passkeys={null}
        codeOff={codeOff}
      />,
    );
    expect(screen.getByText(said(key))).toBeTruthy();
  });
});
