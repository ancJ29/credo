import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { changeSetup, openApp } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';
import { SLOW } from '../../../tests/wait';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });

/** A new company that holds the layer everybody has, with Tuấn added, in the department `unit` names or in none. */
const withTuan = (inKho: boolean, held = true, position = false) =>
  openApp('/staff', {
    empty: true,
    noStaff: true,
    language: 'vi',
    override: (spied, original) => {
      const made = (async () => {
        const { setup, version } = await original.getStaffSetup();
        if (inKho) {
          const saved = await original.saveStaffSetup(
            { ...setup, departments: [{ name: 'Kho', permissions: {}, extra: {} }] },
            version,
          );
          const departmentId =
            saved.kind === 'saved' ? saved.doc.setup.departments[0]?.id : undefined;
          await original.addEmployee({ name: 'Tuấn', extra: {}, departmentId });
        } else if (position) {
          const saved = await original.saveStaffSetup(
            { ...setup, positions: [{ name: 'Thủ kho', permissions: {}, extra: {} }] },
            version,
          );
          const positionId = saved.kind === 'saved' ? saved.doc.setup.positions[0]?.id : undefined;
          await original.addEmployee({ name: 'Tuấn', extra: {}, positionId });
        } else await original.addEmployee({ name: 'Tuấn', extra: {} });
      })();
      spied.staffCopy.mockImplementation(async (version) => {
        await made;
        return await original.staffCopy(version);
      });
      // a company that holds no layer reads the setup without it
      if (!held) {
        changeSetup(spied, original, ({ base: _layer, ...setup }) => setup);
        spied.staffCopy.mockImplementation(async (version) => {
          await made;
          const read = await original.staffCopy(version);
          return read.changed
            ? { ...read, data: { ...read.data, setup: { ...read.data.setup, base: undefined } } }
            : read;
        });
      }
    },
  });

const permissionsTab = async () => {
  await user.click(await screen.findByText('Tuấn'));
  await user.click(await screen.findByRole('button', { name: words.staff.openFull }));
  await user.click(await screen.findByRole('tab', { name: words.person.tab.permissions }));
};

describe('the permissions tab of a person, in a company that holds the layer everybody has', () => {
  it(
    'reads a person with no department and no position against everyone’s permissions',
    SLOW,
    async () => {
      atWidth('wide');
      withTuan(false);
      await permissionsTab();

      // the key comes with the first dot: a right set away from the level above
      await screen.findAllByRole('heading', { level: 4 });
      expect(screen.queryByText(words.permissions.differsBase)).toBeNull();
      await user.click(screen.getByRole('checkbox', { name: words.permissions.staff_canView }));
      expect((await screen.findAllByText(words.permissions.differsBase)).length).toBeGreaterThan(0);
      expect(screen.queryByText(words.permissions.differsPerson)).toBeNull();
    },
  );

  it(
    'reads a person in a department as before, against the department and position',
    SLOW,
    async () => {
      atWidth('wide');
      withTuan(true);
      await permissionsTab();

      // the key comes with the first dot: a right set away from the level above
      await screen.findAllByRole('heading', { level: 4 });
      expect(screen.queryByText(words.permissions.differsPerson)).toBeNull();
      await user.click(screen.getByRole('checkbox', { name: words.permissions.staff_canView }));
      expect((await screen.findAllByText(words.permissions.differsPerson)).length).toBeGreaterThan(
        0,
      );
    },
  );

  it(
    'reads a person with no department as before in a company that holds no layer',
    SLOW,
    async () => {
      atWidth('wide');
      withTuan(false, false);
      await permissionsTab();

      expect((await screen.findAllByRole('heading', { level: 4 })).length).toBeGreaterThan(0);
      expect(screen.queryByText(words.permissions.differsBase)).toBeNull();
    },
  );

  it(
    'reads a person in a position alone as before, against the department and position',
    SLOW,
    async () => {
      atWidth('wide');
      withTuan(false, true, true);
      await permissionsTab();

      expect((await screen.findAllByRole('heading', { level: 4 })).length).toBeGreaterThan(0);
    },
  );
});
