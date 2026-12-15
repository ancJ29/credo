import { type Language, LANGUAGES, signUpSecretSchema } from '@credo/shared';
import type { Chosen } from './listColumns';
import { createListKeep, forgetLists, sweepLists, type ListKeep } from './listKeep';

const KEYS = {
  device: 'credo.device',
  session: 'credo.session',
  operator: 'credo.operator',
  client: 'credo.client',
  language: 'credo.language',
  shown: 'credo.shown',
  menu: 'credo.menu',
  /** The secret a sign-up made on this phone, by the company's code. */
  signUpKey: (code: string) => `credo.sign-up-key.${code}`,
};

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** What a table's column widths on this device are: the way to read the widths kept (by the column's key, in pixels; read from the device at each call, so a table drawn again reads what was kept last), and the way to keep them again. */
export type ColumnWidths = {
  widths: () => Record<string, number>;
  keep: (widths: Record<string, number>) => void;
};

/** The widths kept under `key`: a width that is not a sensible number is ignored; storage that is broken or denied gives none. */
function readWidths(storage: Store, key: string): Record<string, number> {
  try {
    const stored: unknown = JSON.parse(storage.getItem(key) ?? '{}');
    if (typeof stored !== 'object' || stored === null) return {};
    return Object.fromEntries(
      Object.entries(stored).filter(
        (entry): entry is [string, number] =>
          typeof entry[1] === 'number' &&
          Number.isFinite(entry[1]) &&
          entry[1] > 0 &&
          entry[1] < 4000,
      ),
    );
  } catch {
    return {};
  }
}

/** Keeps the widths under `key`; none kept removes the entry. A storage that refuses is not an error: the widths last this visit only. */
function writeWidths(storage: Store, key: string, widths: Record<string, number>) {
  try {
    if (Object.keys(widths).length === 0) storage.removeItem(key);
    else storage.setItem(key, JSON.stringify(widths));
  } catch {
    // the widths last this visit only
  }
}

/** What a person's choice of a table's columns on this device is: the way to read it (by the column's key, true or false; read from the device at each call), and the way to keep it again. */
export type ShownColumns = {
  choice: () => Chosen;
  keep: (choice: Chosen) => void;
};

/** The choice kept under `key`: a word that is not true or false is ignored; storage that is broken or denied gives none. */
function readChoice(storage: Store, key: string): Chosen {
  try {
    const stored: unknown = JSON.parse(storage.getItem(key) ?? '{}');
    if (typeof stored !== 'object' || stored === null) return {};
    return Object.fromEntries(
      Object.entries(stored).filter(
        (entry): entry is [string, boolean] => typeof entry[1] === 'boolean',
      ),
    );
  } catch {
    return {};
  }
}

/** Keeps the choice under `key`; none left removes the entry. A storage that refuses is not an error: the choice lasts this visit only. */
function writeChoice(storage: Store, key: string, choice: Chosen) {
  try {
    if (Object.keys(choice).length === 0) storage.removeItem(key);
    else storage.setItem(key, JSON.stringify(choice));
  } catch {
    // the choice lasts this visit only
  }
}

const languageOf = (kept: string | null) => LANGUAGES.find((language) => language === kept) ?? null;

/** What this device keeps between visits: the id it minted once, the client it was linked to, the
 * session handle (a reload keeps the sign-in; it sits on the device where the person ticked
 * "Remember me", in the tab's own storage where not), the operator's own handle apart from it, whether
 * the side menu shows, the language its user chose, and the language the last successful boot showed, which speaks before
 * the settings load. */
export function createDeviceStore(
  storage: Store,
  tabStorage: Store = storage,
  now: () => number = Date.now,
) {
  /** The id this tab minted, the fallback where the storage keeps nothing: one id for the tab's life. */
  let minted: string | null = null;
  return {
    /** The storage's id, read at each call (a tab that lost a race to mint sends the one written last); minted on first use and kept, and held in memory too where the storage keeps nothing. */
    deviceId: () => {
      const kept = storage.getItem(KEYS.device);
      if (kept) return kept;
      minted ??= crypto.randomUUID();
      storage.setItem(KEYS.device, minted);
      return minted;
    },
    /** The one client this device belongs to, kept from the link that named it. */
    clientCode: () => storage.getItem(KEYS.client),
    setClientCode: (code: string) => storage.setItem(KEYS.client, code),
    authId: () => tabStorage.getItem(KEYS.session) ?? storage.getItem(KEYS.session),
    /** Kept on the device where `remember` (a tick), else in this tab alone; never in both. */
    setAuthId: (authId: string, remember = true) => {
      (remember ? tabStorage : storage).removeItem(KEYS.session);
      (remember ? storage : tabStorage).setItem(KEYS.session, authId);
    },
    /** Whether the handle held is the device's (or none is held): false where it sits in the tab alone. */
    remembered: () => tabStorage.getItem(KEYS.session) === null,
    clearAuthId: () => {
      storage.removeItem(KEYS.session);
      tabStorage.removeItem(KEYS.session);
    },
    /** The secret a sign-up made on this phone for the company at `code`, kept until the approval trades it. Only a secret of the shape one is made in is read back. */
    signUpKey: (code: string): string | null => {
      const found = signUpSecretSchema.safeParse(storage.getItem(KEYS.signUpKey(code)));
      return found.success ? found.data : null;
    },
    setSignUpKey: (code: string, secret: string) => storage.setItem(KEYS.signUpKey(code), secret),
    clearSignUpKey: (code: string) => storage.removeItem(KEYS.signUpKey(code)),
    /** The operator's handle, which opens no client and which no client's opens. */
    operatorAuthId: () => storage.getItem(KEYS.operator),
    setOperatorAuthId: (authId: string) => storage.setItem(KEYS.operator, authId),
    clearOperatorAuthId: () => storage.removeItem(KEYS.operator),
    /** The language chosen on this device, if it is one of ours. */
    language: (): Language | null => languageOf(storage.getItem(KEYS.language)),
    setLanguage: (language: Language) => storage.setItem(KEYS.language, language),
    /** The language the last successful boot showed on this device, if one did. */
    shownLanguage: (): Language | null => languageOf(storage.getItem(KEYS.shown)),
    setShownLanguage: (language: Language) => storage.setItem(KEYS.shown, language),
    /** One person's kept list narrowings in this company: in the storage their sign-in sits in, so an unticked sign-in's die with the tab. */
    listKeep: (person: string): ListKeep =>
      createListKeep(tabStorage.getItem(KEYS.session) === null ? storage : tabStorage, now, {
        client: storage.getItem(KEYS.client),
        person,
      }),
    /** A sign-out: one person's kept list narrowings go, from both storages. */
    forgetLists: (person: string | undefined) => {
      const scope = { client: storage.getItem(KEYS.client), person };
      forgetLists(storage, scope);
      forgetLists(tabStorage, scope);
    },
    /** At boot: the kept list narrowings nobody read again for `KEEP_MS` go, from both storages. */
    sweepLists: () => {
      sweepLists(storage, now);
      sweepLists(tabStorage, now);
    },
    /** A table's column widths on this device: by the company's code (the operator's own pages have none) and the table. The device alone keeps them; nothing is sent. */
    columnWidths: (table: string): ColumnWidths => {
      let company: string | null = null;
      try {
        company = storage.getItem(KEYS.client);
      } catch {
        // storage that is denied leaves the operator's key; the widths are then not read either
      }
      const key = `credo.columns.${company ?? 'operator'}.${table}`;
      return {
        widths: () => readWidths(storage, key),
        keep: (widths) => writeWidths(storage, key, widths),
      };
    },
    /** One person's choice of a table's columns on this device: by the company's code, the person and the table. It holds only keys and true or false, no data of anybody, so a sign-out keeps it; nothing is sent. */
    shownColumns: (table: string, person: string): ShownColumns => {
      let company: string | null = null;
      try {
        company = storage.getItem(KEYS.client);
      } catch {
        // storage that is denied leaves the operator's key; the choice is then not read either
      }
      const key = `credo.shown-columns.${company ?? 'operator'}.${person}.${table}`;
      return {
        choice: () => readChoice(storage, key),
        keep: (choice) => writeChoice(storage, key, choice),
      };
    },
    /** Whether the side menu shows on a PC: it does, until a person hides it. */
    menuShown: () => storage.getItem(KEYS.menu) !== 'hidden',
    setMenuShown: (shown: boolean) => storage.setItem(KEYS.menu, shown ? 'shown' : 'hidden'),
  };
}

export type DeviceStore = ReturnType<typeof createDeviceStore>;
