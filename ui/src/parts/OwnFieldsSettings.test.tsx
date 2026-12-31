import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { DEMO_CODE } from '@credo/shared/demo';
import { openApp } from '../../tests/open';
import { SLOW } from '../../tests/wait';
import { DICTIONARIES } from '../i18n';

const words = DICTIONARIES.en;
const user = userEvent.setup({ delay: null });
const edit = (name: string) => words.setup.edit.replace('{{name}}', name);
const add = () => screen.findByRole('button', { name: words.setup.ownAdd });
const save = () => screen.getByRole('button', { name: words.settings.save });

async function typed(code: string) {
  await user.click(await add());
  const fresh = within(screen.getByRole('group', { name: edit(words.setup.newField) }));
  await user.type(fresh.getByRole('textbox', { name: /^Field code/ }), code);
  await user.type(fresh.getByRole('textbox', { name: /^Vietnamese label/ }), 'Kênh');
  await user.type(fresh.getByRole('textbox', { name: /^English label/ }), 'Channel');
}

describe('the own fields of orders in Settings', () => {
  it('takes a field ticked for the note, saves it by its own press and says so', SLOW, async () => {
    const { api } = openApp('/settings/orders');
    await typed('channel');
    await user.click(screen.getByRole('checkbox', { name: `${words.setup.ownOnNoteLabel}: Kênh` }));
    await user.click(save());

    expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
    expect((await api.getDocumentFields('orders')).setup.customFields).toMatchObject([
      { key: 'channel', onNote: true },
    ]);
  });

  it('has no tick on a delivery note’s rows', SLOW, async () => {
    const { api } = openApp('/settings/deliveries');
    await typed('packs');
    expect(screen.queryByRole('checkbox', { name: /Kênh/ })).toBeNull();
    await user.click(save());
    expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
    expect(api.saveDocumentFields).toHaveBeenCalledOnce();
  });

  it('says what is wanted of a field with no name, and sends nothing', SLOW, async () => {
    const { api } = openApp('/settings/orders');
    await user.click(await add());
    await user.click(save());
    // each empty box says what it lacks, no line over them
    expect(await screen.findByText(words.setup.ownKeyMissing)).toBeTruthy();
    expect(screen.getAllByText(words.setup.ownNameMissing)).toHaveLength(2);
    expect(screen.queryByText(words.setup.ownInvalid)).toBeNull();
    expect(api.saveDocumentFields).not.toHaveBeenCalled();
  });

  it('is saved by the operator for delivery notes too', SLOW, async () => {
    const { api } = openApp(`/operator/clients/${DEMO_CODE}/delivery-setup`, { operator: true });
    await typed('packs');
    await user.click(save());
    expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
    expect(api.setClientDocumentFields).toHaveBeenCalledOnce();
  });

  it('refuses a code the app keeps at its box, and sends nothing', SLOW, async () => {
    const { api } = openApp('/settings/orders');
    await typed('note');
    expect(screen.getByText(words.setup.ownKeyTaken)).toBeTruthy();
    await user.click(save());
    // said at the box alone
    expect(screen.getAllByText(words.setup.ownKeyTaken)).toHaveLength(1);
    expect(screen.queryByText(words.setup.ownInvalid)).toBeNull();
    expect(api.saveDocumentFields).not.toHaveBeenCalled();
  });

  it('says two options of one name at their boxes', SLOW, async () => {
    const { api } = openApp('/settings/orders');
    await typed('channel');
    await user.click(screen.getAllByLabelText(words.setup.ownKind)[0]);
    await user.click(screen.getByRole('option', { name: words.setup.ownKindChoice }));
    for (let at = 0; at < 2; at += 1) {
      await user.click(screen.getByRole('button', { name: words.setup.ownOptionAdd }));
      await user.type(screen.getAllByLabelText(words.setup.ownOptionVi)[at], 'Zalo');
    }
    expect(screen.getAllByText(words.setup.ownOptionTwice)).toHaveLength(2);
    await user.click(save());
    expect(screen.getAllByText(words.setup.ownOptionTwice)).toHaveLength(2);
    expect(api.saveDocumentFields).not.toHaveBeenCalled();
  });

  it(
    'says why over the fields where no box is wrong on its own, a name past its length, and sends nothing',
    SLOW,
    async () => {
      const { api } = openApp('/settings/orders');
      await typed('channel');
      await user.click(screen.getByRole('textbox', { name: /^English label/ }));
      await user.paste('x'.repeat(200));

      await user.click(save());

      expect(await screen.findByText(words.setup.ownInvalid)).toBeTruthy();
      expect(api.saveDocumentFields).not.toHaveBeenCalled();
    },
  );

  it(
    'answers a second refused press: one of two wrong fields mended, it opens the other',
    SLOW,
    async () => {
      const { api } = openApp('/settings/orders');
      for (const code of ['channel', 'packs']) {
        await user.click(await add());
        const fresh = within(screen.getByRole('group', { name: edit(words.setup.newField) }));
        await user.type(fresh.getByRole('textbox', { name: /^Field code/ }), code);
        await user.type(fresh.getByRole('textbox', { name: /^Vietnamese label/ }), code);
      }
      const english = () => screen.getByRole('textbox', { name: /^English label/ });

      await user.click(save());
      await waitFor(() => expect(document.activeElement).toBe(english()));
      expect(screen.getByRole('group', { name: edit('channel') })).toBeTruthy();
      await user.type(english(), 'Channel');
      await user.click(save());

      expect(await screen.findByRole('group', { name: edit('packs') })).toBeTruthy();
      expect(api.saveDocumentFields).not.toHaveBeenCalled();
    },
  );

  it('takes what was typed back by Undo, and sends nothing', SLOW, async () => {
    const { api } = openApp('/settings/orders');
    await typed('channel');

    await user.click(screen.getByRole('button', { name: words.settings.undo }));

    expect(screen.queryByRole('group', { name: edit(words.setup.newField) })).toBeNull();
    expect(screen.queryByText('Kênh')).toBeNull();
    expect(api.saveDocumentFields).not.toHaveBeenCalled();
  });

  it('says a save over a newer one and reads it again', SLOW, async () => {
    openApp('/settings/orders', { cue: 'saveDocumentFields:409' });
    await typed('channel');
    await user.click(save());
    expect(await screen.findByText(words.setup.conflict)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.setup.conflictReload }));
    await waitFor(() => expect(screen.queryByText(words.setup.conflict)).toBeNull());
  });

  it('is saved by the operator in the root’s place', SLOW, async () => {
    const { api } = openApp(`/operator/clients/${DEMO_CODE}/order-setup`, { operator: true });
    await typed('channel');
    await user.click(save());
    expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
    expect(api.setClientDocumentFields).toHaveBeenCalledOnce();
  });
});
