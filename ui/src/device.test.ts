import { describe, expect, it } from 'vitest';
import { createDeviceStore } from './device';

const memory = () => {
  const kept = new Map<string, string>();
  return {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
};

describe('what the device keeps', () => {
  it('mints a device id once and keeps it', () => {
    const storage = memory();
    const first = createDeviceStore(storage).deviceId();

    expect(first).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    expect(createDeviceStore(storage).deviceId()).toBe(first);
  });

  it('keeps the session handle until it is cleared', () => {
    const storage = memory();
    const device = createDeviceStore(storage);
    expect(device.authId()).toBeNull();

    device.setAuthId('d.secret');
    expect(createDeviceStore(storage).authId()).toBe('d.secret');

    device.clearAuthId();
    expect(createDeviceStore(storage).authId()).toBeNull();
  });

  it('keeps a ticked sign-in on the device: another tab is signed in', () => {
    const kept = memory();
    const device = createDeviceStore(kept, memory());

    device.setAuthId('d.secret', true);

    expect(createDeviceStore(kept, memory()).authId()).toBe('d.secret');
  });

  it('keeps an unticked sign-in in the tab: a reload is signed in, another tab is not', () => {
    const kept = memory();
    const tab = memory();
    createDeviceStore(kept, tab).setAuthId('d.secret', false);

    expect(createDeviceStore(kept, tab).authId()).toBe('d.secret');
    expect(createDeviceStore(kept, memory()).authId()).toBeNull();
    expect(kept.getItem('credo.session')).toBeNull();
  });

  it('says where the handle sits: the device\u2019s unless it is held in the tab alone', () => {
    const device = createDeviceStore(memory(), memory());
    expect(device.remembered()).toBe(true);
    device.setAuthId('in.tab', false);
    expect(device.remembered()).toBe(false);
    device.setAuthId('on.device');
    expect(device.remembered()).toBe(true);
  });

  it('clears the handle wherever it was kept, and a new one replaces the old', () => {
    const kept = memory();
    const tab = memory();
    const device = createDeviceStore(kept, tab);

    device.setAuthId('on.device', true);
    device.clearAuthId();
    expect(device.authId()).toBeNull();
    expect(kept.getItem('credo.session')).toBeNull();

    device.setAuthId('in.tab', false);
    device.clearAuthId();
    expect(device.authId()).toBeNull();
    expect(tab.getItem('credo.session')).toBeNull();

    device.setAuthId('on.device', true);
    device.setAuthId('in.tab', false);
    expect(kept.getItem('credo.session')).toBeNull();
    device.setAuthId('on.device.again', true);
    expect(tab.getItem('credo.session')).toBeNull();
    expect(createDeviceStore(kept, memory()).authId()).toBe('on.device.again');
  });

  it('keeps whether the side menu shows: it does until a person hides it', () => {
    const storage = memory();
    const device = createDeviceStore(storage);
    expect(device.menuShown()).toBe(true);

    device.setMenuShown(false);
    expect(createDeviceStore(storage).menuShown()).toBe(false);

    device.setMenuShown(true);
    expect(createDeviceStore(storage).menuShown()).toBe(true);
  });

  it('keeps the client it was linked to, apart from every handle', () => {
    const storage = memory();
    const device = createDeviceStore(storage);
    expect(device.clientCode()).toBeNull();

    device.setClientCode('minh-phat');
    expect(createDeviceStore(storage).clientCode()).toBe('minh-phat');
    expect(device.authId()).toBeNull();
    expect(device.operatorAuthId()).toBeNull();
  });

  it('keeps the operator’s handle apart from a client’s, so each is cleared alone', () => {
    const storage = memory();
    const device = createDeviceStore(storage);
    device.setAuthId('client.secret');
    device.setOperatorAuthId('operator.secret');

    device.clearOperatorAuthId();
    expect(device.operatorAuthId()).toBeNull();
    expect(device.authId()).toBe('client.secret');

    device.setOperatorAuthId('operator.again');
    device.clearAuthId();
    expect(createDeviceStore(storage).operatorAuthId()).toBe('operator.again');
  });

  it('keeps the language chosen, and reads no language it does not offer', () => {
    const storage = memory();
    const device = createDeviceStore(storage);
    expect(device.language()).toBeNull();

    device.setLanguage('en');
    expect(createDeviceStore(storage).language()).toBe('en');

    storage.setItem('credo.language', 'fr');
    expect(device.language()).toBeNull();
  });

  it('keeps the language the last boot showed, apart from the one chosen, and reads no language it does not offer', () => {
    const storage = memory();
    const device = createDeviceStore(storage);
    expect(device.shownLanguage()).toBeNull();

    device.setShownLanguage('en');
    expect(createDeviceStore(storage).shownLanguage()).toBe('en');
    expect(device.language()).toBeNull();

    storage.setItem('credo.shown', 'fr');
    expect(device.shownLanguage()).toBeNull();
  });
});

describe('what the device keeps of the lists', () => {
  it('keeps a list’s narrowing where the sign-in sits: on the device for a ticked sign-in, in the tab for an unticked one', () => {
    const kept = memory();
    const tab = memory();
    const device = createDeviceStore(kept, tab);
    device.setClientCode('minh-phat');

    device.setAuthId('d.s', true);
    device.listKeep('root').write('staff', { q: 'lan' });
    expect(createDeviceStore(kept, memory()).listKeep('root').read('staff')).toEqual({ q: 'lan' });

    device.setAuthId('d.s', false);
    device.listKeep('root').write('staff', { q: 'an' });
    expect(device.listKeep('root').read('staff')).toEqual({ q: 'an' });
    expect(createDeviceStore(kept, memory()).listKeep('root').read('staff')).toEqual({ q: 'lan' });
  });

  it('forgets a person’s lists from both storages, and reads the clock it is given', () => {
    const kept = memory();
    const tab = memory();
    const device = createDeviceStore(kept, tab, () => 0);
    device.setAuthId('d.s', true);
    device.listKeep('root').write('staff', { q: 'lan' });
    device.setAuthId('d.s', false);
    device.listKeep('root').write('staff', { q: 'an' });

    device.forgetLists('root');

    device.setAuthId('d.s', true);
    expect(device.listKeep('root').read('staff')).toBeNull();
    device.setAuthId('d.s', false);
    expect(device.listKeep('root').read('staff')).toBeNull();
  });

  it('sweeps the old keeps from both storages at boot', () => {
    const listed = () => {
      const store = memory();
      const keys: string[] = [];
      return {
        ...store,
        setItem: (key: string, value: string) => {
          store.setItem(key, value);
          if (!keys.includes(key)) keys.push(key);
        },
        removeItem: (key: string) => {
          store.removeItem(key);
          keys.splice(keys.indexOf(key), 1);
        },
        get length() {
          return keys.length;
        },
        key: (at: number) => keys[at] ?? null,
      };
    };
    const kept = listed();
    const tab = listed();
    kept.setItem('credo.list.a.b.staff', 'not json');
    tab.setItem('credo.list.a.c.staff', 'not json');
    tab.setItem('credo.language', 'vi');

    createDeviceStore(kept, tab, () => 0).sweepLists();

    expect(kept.length).toBe(0);
    expect(tab.length).toBe(1);
  });
});

describe('a table’s column widths', () => {
  it('are kept by the company and the table, and none kept removes the entry', () => {
    const storage = memory();
    const device = createDeviceStore(storage);
    device.columnWidths('staff').keep({ phone: 200 });
    expect(storage.getItem('credo.columns.operator.staff')).toBe('{"phone":200}');
    expect(device.columnWidths('staff').widths()).toEqual({ phone: 200 });

    device.setClientCode('minh-phat');
    expect(device.columnWidths('staff').widths()).toEqual({});
    device.columnWidths('staff').keep({ name: 150 });
    expect(storage.getItem('credo.columns.minh-phat.staff')).toBe('{"name":150}');
    device.columnWidths('staff').keep({});
    expect(storage.getItem('credo.columns.minh-phat.staff')).toBeNull();
  });

  it('ignore a width that is not a sensible number, and a stored value that is not widths', () => {
    const storage = memory();
    const device = createDeviceStore(storage);
    const key = 'credo.columns.operator.staff';
    storage.setItem(key, JSON.stringify({ a: 200, b: 'wide', c: 0, d: 4000, e: -3 }));
    expect(device.columnWidths('staff').widths()).toEqual({ a: 200 });
    for (const stored of ['null', '5', '{not json']) {
      storage.setItem(key, stored);
      expect(device.columnWidths('staff').widths()).toEqual({});
    }
  });

  it('last this visit only where the storage is denied or full', () => {
    const refusing = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('full');
      },
      removeItem: () => undefined,
    };
    const columns = createDeviceStore(refusing).columnWidths('staff');
    expect(columns.widths()).toEqual({});
    expect(() => columns.keep({ phone: 200 })).not.toThrow();
  });
});
