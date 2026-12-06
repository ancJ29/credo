import {
  MAX_CUSTOM_FIELDS,
  mergeStaff,
  pictureCopies,
  picturesAgainst,
  picturesOf,
  readSettingsFile,
  SETTINGS_FILE_MAX_BYTES,
  STAFF_PARTS,
  staffPartsOf,
  type ClientConfiguration,
  type ClientListItem,
  type ClientStaffSetupReply,
  type ClientSettingsShownReply,
  type ClientSignInMethodsReply,
  type ConfigDoc,
  type FilePart,
  type PictureKind,
  type StaffSwitchesReply,
} from '@credo/shared';
import { Stack } from '@mantine/core';
import { type SubmitEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { ActionButton } from '../../components/atoms/ActionButton';
import { PageState } from '../../components/organisms/PageState';
import { companyAddress } from '../../companyGroups';
import { Loaded } from '../../frame/Loaded';
import { ApiError, type Api } from '../../api';
import { refusal, useLoad, type OperatorPageProps } from '../../page';
import {
  changedItems,
  changeName,
  partName,
  pictureName,
  SettingsFile,
  type ChosenRead,
} from '../../parts/SettingsFile';
import { TicksPage, useSavedFades } from '../../parts/TicksPage';
import { useSave } from '../../useSave';

type Docs = {
  settings: ConfigDoc;
  shown: ClientSettingsShownReply;
  methods: ClientSignInMethodsReply;
  switches: StaffSwitchesReply;
  staff: ClientStaffSetupReply;
};

/** Every part of the client as the operator's routes serve it now, each with its version. */
const readDocs = async (api: Api, code: string): Promise<Docs> => {
  const [settings, shown, methods, switches, staff] = await Promise.all([
    api.getClientSettings(code),
    api.getSettingsShown(code),
    api.getClientSignInMethods(code),
    api.getStaffSwitches(code),
    api.getClientStaffSetup(code),
  ]);
  return { settings, shown, methods, switches, staff };
};

/** The client's parts as the file writes them. */
const configurationOf = (docs: Docs, code: string): ClientConfiguration => ({
  pictures: picturesOf(docs.settings, code),
  settings: docs.settings.config,
  shown: docs.shown.shown,
  signInMethods: docs.methods.methods,
  staffSwitches: docs.switches.switches,
  ...staffPartsOf(docs.staff.setup),
});

/** The clients the file's pictures name, other than this one, each read as the operator's settings read serves them: a client not on this credo (404) or moving (409) is none, any other failure is the read's. */
async function readSources(
  api: Api,
  code: string,
  file: Partial<ClientConfiguration>,
  docs: Docs,
): Promise<Record<string, ConfigDoc | null>> {
  const codes = [
    ...new Set(
      pictureCopies(file.pictures, picturesOf(docs.settings, code)).map((c) => c.from.code),
    ),
  ].filter((named) => named !== code);
  const read = await Promise.all(
    codes.map(async (named): Promise<[string, ConfigDoc | null]> => {
      try {
        return [named, await api.getClientSettings(named)];
      } catch (error) {
        if (error instanceof ApiError && (error.status === 404 || error.status === 409)) {
          return [named, null];
        }
        throw error;
      }
    }),
  );
  return Object.fromEntries(read);
}

/** The order the parts are saved in, the staff setup's four as one step: the content first, what the company sees last. */
const SAVE_ORDER: readonly (readonly FilePart[])[] = [
  ['settings'],
  ['pictures'],
  STAFF_PARTS,
  ['staffSwitches'],
  ['signInMethods'],
  ['shown'],
];

/** Why a save stopped: someone's newer record, the server's refusal or a failure. */
type Stop = {
  saved: FilePart[];
  /** The pictures copied before a stop inside the pictures step. */
  copied: PictureKind[];
  part: FilePart;
  why: 'conflict' | 'refused' | 'failed';
};

const STOPPED = {
  conflict: 'settings.file.stoppedConflict',
  refused: 'settings.file.stoppedRefused',
  failed: 'settings.file.stoppedFailed',
} as const;

/** What a part's save left: the docs with the part's answer put in, or a newer record's. */
const after = <K extends keyof Docs>(
  docs: Docs,
  key: K,
  result: { kind: 'saved'; doc: Docs[K] } | { kind: 'conflict' },
): { kind: 'saved'; docs: Docs } | { kind: 'conflict' } =>
  result.kind === 'saved'
    ? { kind: 'saved', docs: { ...docs, [key]: result.doc } }
    : { kind: 'conflict' };

/** One step of the file saved over the version read (the staff setup's parts are one step, named by its first): the docs after it, or a newer record's. */
async function savePart(
  api: Api,
  code: string,
  part: FilePart,
  file: Partial<ClientConfiguration>,
  docs: Docs,
  onCopied: (picture: PictureKind) => void,
): Promise<{ kind: 'saved'; docs: Docs } | { kind: 'conflict' }> {
  if (part === 'settings') {
    const config = file.settings as ClientConfiguration['settings'];
    return after(
      docs,
      'settings',
      await api.setClientSettings(code, { config, version: docs.settings.version }),
    );
  }
  if (part === 'pictures') {
    // Each picture the file names is copied over the tag read, one after another; the doc each answers is the next one's.
    let settings = docs.settings;
    for (const { picture, from } of pictureCopies(file.pictures, picturesOf(settings, code))) {
      const result = await api.copyClientPicture(
        code,
        picture,
        from,
        settings.pictures[picture]?.version || null,
      );
      if (result.kind === 'conflict') return { kind: 'conflict' };
      settings = result.doc;
      onCopied(picture);
    }
    return { kind: 'saved', docs: { ...docs, settings } };
  }
  if ((STAFF_PARTS as readonly FilePart[]).includes(part)) {
    const { setup } = mergeStaff(file, docs.staff.setup);
    return after(docs, 'staff', await api.setClientStaffSetup(code, setup, docs.staff.version));
  }
  if (part === 'staffSwitches') {
    const switches = file.staffSwitches as ClientConfiguration['staffSwitches'];
    return after(
      docs,
      'switches',
      await api.setStaffSwitches(code, { switches, version: docs.switches.version }),
    );
  }
  if (part === 'signInMethods') {
    const methods = file.signInMethods as ClientConfiguration['signInMethods'];
    return after(
      docs,
      'methods',
      await api.setClientSignInMethods(code, { methods, version: docs.methods.version }),
    );
  }
  const shown = file.shown as ClientConfiguration['shown'];
  return after(
    docs,
    'shown',
    await api.setSettingsShown(code, { shown, version: docs.shown.version }),
  );
}

type FormProps = {
  api: Api;
  client: ClientListItem;
  /** The client's parts as first read. */
  first: Docs;
  onSignedOut: () => void;
};

/** A chosen file read at once: refused unread when it is over the bound, a decode that fails (not UTF-8) read as text that is not JSON, else the file's text read. (Never `FileReader`: the walks page's jsdom refuses it for a file of another realm.) */
async function readChosen(file: File): Promise<ChosenRead> {
  if (file.size > SETTINGS_FILE_MAX_BYTES) {
    return { kind: 'refused', problems: [{ kind: 'tooBig' }] };
  }
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
  } catch {
    return { kind: 'refused', problems: [{ kind: 'not-json' }] };
  }
  return readSettingsFile(text);
}

/**
 * The page of one client's settings file: its title, what it is for, the way back, the file, and the file chosen to read, saved as the staff switches are: the save bar names the items the file would change, "Lưu thay đổi" sends each part that differs over the version read, one after another (the settings, the pictures, the staff setup, the staff record's items, the sign-in methods, the groups shown), "Hoàn tác" drops the file. All saved, the answer is the parts now and the file is cleared; a part not saved stops there: the page says which parts saved and which did not, reads every part again, compares the file anew and keeps it, so Save sends the rest.
 */
function SettingsFileForm({ api, client, first, onSignedOut }: FormProps) {
  const { t } = useTranslation();
  /** The parts as read, as saved, or as a stop showed them. */
  const [docs, setDocs] = useState(first);
  const [read, setRead] = useState<ChosenRead | null>(null);
  /** Counts the files cleared, so the file field starts empty again. */
  const [cleared, setCleared] = useState(0);
  const [saved, setSaved] = useState<'saved' | null>(null);
  const [stop, setStop] = useState<Stop | null>(null);
  const { busy, run } = useSave<Docs>({ onSignedOut });
  useSavedFades(saved, setSaved);
  /** The clients the file's pictures name, as read when it was chosen or after a stop. */
  const [sources, setSources] = useState<Record<string, ConfigDoc | null>>({});
  /** The clients the file's pictures name could not be read. */
  const [sourcesFailed, setSourcesFailed] = useState(false);
  const config = configurationOf(docs, client.code);
  const file = read?.kind === 'read' ? read.parts : null;
  /** The own fields' keys a new field may not take, told against the setup now. */
  const merged = file ? mergeStaff(file, docs.staff.setup) : null;
  const refusedKeys = merged?.refusedKeys ?? [];
  const against = picturesAgainst(file?.pictures, client.code, docs.settings, sources);
  const problems = [
    ...(merged?.heldTwice ?? []).map(({ part, name, inFile }) => ({
      kind: inFile ? ('storedTwice' as const) : ('heldTwice' as const),
      part,
      name,
    })),
    ...refusedKeys.map((key) => ({ kind: 'fieldKey' as const, key })),
    ...(merged && merged.fieldCount > MAX_CUSTOM_FIELDS
      ? [{ kind: 'fieldsMost' as const, count: merged.fieldCount, most: MAX_CUSTOM_FIELDS }]
      : []),
    ...against.problems,
  ];
  const shownRead: ChosenRead | null = problems.length > 0 ? { kind: 'refused', problems } : read;
  const changes = file && problems.length === 0 ? changedItems(config, file) : [];
  /** The file chosen last: a read that ends after another choice is not of it and is dropped. */
  const chosenLast = useRef<File | null>(null);
  const choose = (chosen: File | null) => {
    chosenLast.current = chosen;
    setStop(null);
    setSaved(null);
    setSourcesFailed(false);
    if (chosen === null) setRead(null);
    else
      void readChosen(chosen)
        .then(async (result) => {
          // The clients the file's pictures name are read before the file is shown, so its table and its problems come together.
          const named =
            result.kind === 'read' ? await readSources(api, client.code, result.parts, docs) : {};
          if (chosenLast.current !== chosen) return;
          setSources(named);
          setRead(result);
        })
        .catch((error: unknown) => {
          refusal(error, { onSignedOut });
          if (chosenLast.current !== chosen) return;
          setRead(null);
          setSourcesFailed(true);
        });
  };
  const drop = () => {
    chosenLast.current = null;
    setStop(null);
    setRead(null);
    setSourcesFailed(false);
    setCleared((count) => count + 1);
  };

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (file === null || changes.length === 0) return;
    setSaved(null);
    setStop(null);
    const steps = SAVE_ORDER.map((step) =>
      step.filter((part) => changes.some((change) => change.part === part)),
    ).filter((step) => step.length > 0);
    const done: FilePart[] = [];
    const copied: PictureKind[] = [];
    let stopped: Stop | null = null;
    let signedOut = false;
    let now = docs;
    const answer = await run(async () => {
      for (const step of steps) {
        const part = step[0];
        try {
          const result = await savePart(api, client.code, part, file, now, (picture) =>
            copied.push(picture),
          );
          if (result.kind === 'conflict') {
            stopped = { saved: [...done], copied: [...copied], part, why: 'conflict' };
            return result;
          }
          now = result.docs;
          done.push(...step);
        } catch (error) {
          signedOut = error instanceof ApiError && error.status === 401;
          stopped = {
            saved: [...done],
            copied: [...copied],
            part,
            why: error instanceof ApiError && error.status === 400 ? 'refused' : 'failed',
          };
          throw error;
        }
      }
      return { kind: 'saved' as const };
    });
    if (answer) {
      setDocs(now);
      drop();
      setSaved('saved');
    } else {
      // Nothing is rolled back: what saved stays, and every part is read again to compare the file anew.
      setDocs(now);
      setStop(stopped);
      if (!signedOut) {
        try {
          const fresh = await readDocs(api, client.code);
          setSources(await readSources(api, client.code, file, fresh));
          setDocs(fresh);
        } catch (error) {
          refusal(error, { onSignedOut });
        }
      }
    }
  }

  const message =
    stop === null
      ? undefined
      : {
          kind: stop.why === 'conflict' ? ('warning' as const) : ('error' as const),
          text: `${
            stop.saved.length > 0 || stop.copied.length > 0
              ? `${t('settings.file.savedParts', {
                  saved: [
                    ...stop.saved.map((part) => partName(t, part)),
                    ...stop.copied.map((picture) => pictureName(t, picture)),
                  ].join(', '),
                })} `
              : ''
          }${t(STOPPED[stop.why], { part: partName(t, stop.part) })}`,
        };

  return (
    <TicksPage
      title={t('operator.settingsFileTitle', { name: client.name })}
      intro={t('operator.settingsFileIntro', { name: client.name })}
      back={{ href: companyAddress(client.code), children: client.name }}
      saved={saved === 'saved'}
      message={message}
      changed={changes.map((change) => changeName(t, change))}
      busy={busy}
      onUndo={drop}
      onSubmit={(event) => void save(event)}
    >
      <SettingsFile
        key={cleared}
        config={config}
        code={client.code}
        read={shownRead}
        pictures={against.rows}
        failed={sourcesFailed}
        onChoose={choose}
      />
    </TicksPage>
  );
}

/**
 * One client's configuration as a JSON file, at `/operator/clients/:code/settings-file`: the stored
 * settings, the groups shown, the sign-in methods, the staff record's items and the staff setup to download or to copy, so the same
 * configuration can be taken to another client. A code that is not in the list is said so, with the
 * way back.
 */
export function SettingsFilePage({ api, onSignedOut }: OperatorPageProps) {
  const { t } = useTranslation();
  const { code = '' } = useParams();
  const loaded = useLoad(
    ['settings-file', code],
    async () => {
      const client = (await api.listClients()).find((item) => item.code === code);
      return client ? { client, docs: await readDocs(api, code) } : null;
    },
    { onSignedOut },
    { fresh: true },
  );
  return (
    <Loaded status={loaded.status} onRetry={loaded.reload}>
      {loaded.data ? (
        <SettingsFileForm
          api={api}
          client={loaded.data.client}
          first={loaded.data.docs}
          onSignedOut={onSignedOut}
        />
      ) : (
        <Stack align="flex-start" gap="lg">
          <PageState state="notFound">{t('operator.rootUnknown')}</PageState>
          <ActionButton meaning="other" to="/operator/clients">
            {t('operator.back')}
          </ActionButton>
        </Stack>
      )}
    </Loaded>
  );
}
