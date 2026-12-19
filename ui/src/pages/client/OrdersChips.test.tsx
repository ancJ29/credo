import { DEFAULT_FLOW, type FlowColour, type FlowConfig } from '@credo/shared';
import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { openApp, type Spied } from '../../../tests/open';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { type Api } from '../../api';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.en;

beforeEach(hideByWidthNow);

/** The company's flow as its copy gives it, the colour of the order status `key` changed to `colour`. */
const coloured = (key: string, colour: string) => (spied: Spied, original: Api) => {
  spied.listFieldsCopy.mockImplementation(async (version) => {
    const read = await original.listFieldsCopy(version);
    if (!read.changed) return read;
    const flow: FlowConfig = read.data.flow ?? DEFAULT_FLOW;
    const order = flow.kinds['order']!;
    return {
      ...read,
      data: {
        ...read.data,
        flow: {
          ...flow,
          kinds: {
            ...flow.kinds,
            order: {
              ...order,
              statuses: order.statuses.map((one) =>
                one.key === key ? { ...one, colour: colour as FlowColour } : one,
              ),
            },
          },
        },
      },
    };
  });
};

describe('the phone’s status chips', () => {
  it('draw a status whose colour this build does not know in the muted grey, and every other in its own', async () => {
    atWidth('phone');
    openApp('/orders', { language: 'en', override: coloured('confirmed', 'a-newer-colour') });

    const group = await screen.findByRole('group', { name: words.orders.chipsLabel });
    await waitFor(() => expect(within(group).getAllByRole('button').length).toBeGreaterThan(2));
    const dots = within(group)
      .getAllByRole('button')
      .map((chip) => chip.getAttribute('style') ?? '');
    // the muted grey of the table's own rows
    expect(dots.filter((style) => style.includes('#5b6472'))).toHaveLength(1);
  });
});
