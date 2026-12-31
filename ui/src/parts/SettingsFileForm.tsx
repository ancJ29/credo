import {
  LIST_FIELD_PARTS,
  MAX_CUSTOM_FIELDS,
  mergeFields,
  mergeStaff,
  filePressesOf,
  mergePresses,
  pressesProblems,
  pictureCopies,
  picturesAgainst,
  picturesOf,
  picksProblems,
  readSettingsFile,
  settingsAfterFile,
  STAFF_PARTS,
  staffConfig,
  staffPartsOf,
  type ClientConfiguration,
  type ClientFlowReply,
  type ClientStaffSetupReply,
  type ClientSettingsShownReply,
  type ClientSignInMethodsReply,
  type ConfigDoc,
  type CustomField,
  type FilePart,
  type Language,
  type ListFieldPart,
  type ListSetupDoc,
  type PictureKind,
  type ClientPressesDoc,
  type StaffSwitchesReply,
  flowOfLine,
} from '@credo/shared';
import { type SubmitEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormMessage } from '../components/molecules/FormMessage';
import { companyAddress } from '../companyGroups';
import { ApiError, type Api } from '../api';
import { chosenText } from '../chosenFile';
import { type ClientFormProps, useLoad } from '../page';
import {
  changedItems,
  changeName,
  partName,
  pictureName,
  SettingsFile,
  stepName,
  type ChosenRead,
} from './SettingsFile';
import { TicksPage, useSavedFades } from './TicksPage';
import { SETUP_CALLS } from '../setupCalls';
import { useSave } from '../useSave';
import { useStateWord } from '../flow';

export type Docs = {
  settings: ConfigDoc;
  shown: ClientSettingsShownReply;
  methods: ClientSignInMethodsReply;
  switches: StaffSwitchesReply;
  staff: ClientStaffSetupReply;
  customers: ListSetupDoc;
  products: ListSetupDoc;
  orders: ListSetupDoc;
  deliveries: ListSetupDoc;
  flow: ClientFlowReply;
  presses: ClientPressesDoc;
};

/** Every part of the client as the operator's routes serve it now, each with its version. */
export const readDocs = async (api: Api, code: string): Promise<Docs> => {
  const [
    settings,
    shown,
    methods,
    switches,
    staff,
    customers,
    products,
    orders,
    deliveries,
    flow,
    presses,
  ] = await Promise.all([
    api.getClientSettings(code),
    api.getSettingsShown(code),
    api.getClientSignInMethods(code),
    api.getStaffSwitches(code),
    api.getClientStaffSetup(code),
    SETUP_CALLS.customers.getFor(api, code),
    SETUP_CALLS.products.getFor(api, code),
    SETUP_CALLS.orders.getFor(api, code),
    SETUP_CALLS.deliveries.getFor(api, code),
    api.getFlow(code),
    api.getClientPresses(code),
  ]);
  return {
    settings,
    shown,
    methods,
    switches,
    staff,
    customers,
    products,
    orders,
    deliveries,
    flow,
    presses,
  };
};

/** The client's parts as the file writes them. */
const configurationOf = (docs: Docs, code: string): ClientConfiguration => ({
  pictures: picturesOf(docs.settings, code),
  settings: docs.settings.config,
  shown: docs.shown.shown,
  signInMethods: docs.methods.methods,
  staffSwitches: docs.switches.switches,
  ...staffPartsOf(docs.staff.setup),
  customerFields: docs.customers.setup.customFields,
  productFields: docs.products.setup.customFields,
  orderFields: docs.orders.setup.customFields,
  deliveryFields: docs.deliveries.setup.customFields,
  line: docs.flow.line,
  presses: filePressesOf(
    docs.presses.presses,
    docs.staff.setup.departments,
    flowOfLine(docs.flow.line),
  ),
});

/** The clients the file's pictures name, other than this one. */
const namedClients = (
  file: Partial<ClientConfiguration> | null,
  docs: Docs,
  code: string,
): string[] =>
  file
    ? [
        ...new Set(
          pictureCopies(file.pictures, picturesOf(docs.settings, code)).map((c) => c.from.code),
        ),
      ].filter((named) => named !== code)
    : [];

/** Each client named, read as the operator's settings read serves them: a client not on this credo (404) or moving (409) is none, any other failure is the read's. */
async function readSources(api: Api, codes: string[]): Promise<Record<string, ConfigDoc | null>> {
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

/** The order the parts are saved in, the staff setup's four as one step and each list's own fields a step of their own: the content first, what the company sees last. */
const SAVE_ORDER: readonly (readonly FilePart[])[] = [
  ['settings'],
  ['pictures'],
  STAFF_PARTS,
  ['customerFields'],
  ['productFields'],
  ['orderFields'],
  ['deliveryFields'],
  ['line'],
  ['presses'],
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
    // A file that names no choice about prices leaves the company's own.
    const config = settingsAfterFile(
      file.settings as ClientConfiguration['settings'],
      docs.settings.config,
    );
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
  if (part in LIST_FIELD_PARTS) {
    const list = LIST_FIELD_PARTS[part as ListFieldPart];
    const doc = docs[list];
    const customFields = mergeFields(
      doc.setup.customFields,
      file[part as ListFieldPart] as CustomField[],
    );
    const saved = await SETUP_CALLS[list].saveFor(api, code, { customFields }, doc.version);
    return after(docs, list, saved);
  }
  if (part === 'line') {
    const line = file.line as ClientConfiguration['line'];
    return after(docs, 'flow', await api.setFlow(code, { line, version: docs.flow.version }));
  }
  if (part === 'presses') {
    // after the staff's and the statuses' steps: the departments have their ids and the steps are there
    const presses = mergePresses(
      file.presses as NonNullable<ClientConfiguration['presses']>,
      docs.presses.presses,
      docs.staff.setup.departments,
    );
    return after(
      docs,
      'presses',
      await api.setClientPresses(code, { presses, version: docs.presses.version }),
    );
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
  // The groups the file names, laid over the company's own: a group it does not name stays as it is.
  const shown = { ...docs.shown.shown, ...file.shown };
  return after(
    docs,
    'shown',
    await api.setSettingsShown(code, { shown, version: docs.shown.version }),
  );
}

/** A chosen file read at once. */
async function readChosen(file: File): Promise<ChosenRead> {
  const chosen = await chosenText(file);
  return chosen.kind === 'refused' ? chosen : readSettingsFile(chosen.text);
}

/** The file read, without the pictures copied from it: each is at a version of its own here, never its source's, so the compare would name it again. */
const withoutPictures = (
  read: Extract<ChosenRead, { kind: 'read' }>,
  copied: readonly PictureKind[],
): ChosenRead => {
  const none = Object.fromEntries(copied.map((kind) => [kind, null]));
  return { ...read, parts: { ...read.parts, pictures: { ...read.parts.pictures, ...none } } };
};

/**
 * The page of one client's settings file: its title, what it is for, the way back, the file, and the file chosen to read, saved as the staff switches are: the save bar names the items the file would change, "Lưu thay đổi" sends each part that differs over the version read, one after another (the settings, the pictures, the staff setup, the customers' own fields, the products' own fields, the statuses and rules, who presses each step, the staff record's items, the sign-in methods, the groups shown), "Hoàn tác" drops the file. All saved, the answer is the parts now and the file is cleared; a part not saved stops there: the page says which parts saved and which did not, reads every part again, compares the file anew and keeps it, so Save sends the rest.
 */
export function SettingsFileForm({
  api,
  client,
  doc: docs,
  put,
  check,
  onSignedOut,
}: ClientFormProps<Docs>) {
  const { t, i18n } = useTranslation();
  const stateWord = useStateWord();
  const [read, setRead] = useState<ChosenRead | null>(null);
  /** Counts the files cleared, so the file field starts empty again. */
  const [cleared, setCleared] = useState(0);
  const [saved, setSaved] = useState<'saved' | null>(null);
  const [stop, setStop] = useState<Stop | null>(null);
  const { busy, run } = useSave<Docs>({ onSignedOut });
  useSavedFades(saved, setSaved);
  /** Counts the files chosen, so the clients its pictures name are read anew at each choice. */
  const [chosen, setChosen] = useState(0);
  const config = configurationOf(docs, client.code);
  const named = namedClients(read?.kind === 'read' ? read.parts : null, docs, client.code);
  /** The clients the file's pictures name, read before the file is shown, so its table and its problems come together. */
  const sources = useLoad(
    ['settings-file-sources', client.code, chosen, named],
    () => readSources(api, named),
    { onSignedOut },
    { fresh: true },
  );
  const file = read?.kind === 'read' && sources.status === 'ready' ? read.parts : null;
  /** The own fields' keys a new field may not take, told against the setup now. */
  const merged = file ? mergeStaff(file, docs.staff.setup) : null;
  const against = picturesAgainst(file?.pictures, client.code, docs.settings, sources.data ?? {});
  const problems = [
    ...(merged?.heldTwice ?? []).map(({ part, name, inFile }) => ({
      kind: inFile ? ('storedTwice' as const) : ('heldTwice' as const),
      part,
      name,
    })),
    ...(merged && merged.fieldCount > MAX_CUSTOM_FIELDS
      ? [{ kind: 'fieldsMost' as const, count: merged.fieldCount, most: MAX_CUSTOM_FIELDS }]
      : []),
    ...(file?.customFields
      ? picksProblems(
          'customFields',
          mergeFields(staffConfig(docs.staff.setup).customFields, file.customFields),
        )
      : []),
    ...(Object.keys(LIST_FIELD_PARTS) as ListFieldPart[]).flatMap((part) => {
      if (!file?.[part]) return [];
      const fields = mergeFields(docs[LIST_FIELD_PARTS[part]].setup.customFields, file[part]);
      return [
        ...(fields.length > MAX_CUSTOM_FIELDS
          ? [
              {
                kind: 'fieldsMost' as const,
                count: fields.length,
                most: MAX_CUSTOM_FIELDS,
                part,
              },
            ]
          : []),
        ...picksProblems(part, fields),
      ];
    }),
    ...pressesProblems(file?.presses, {
      stored: docs.presses.presses,
      departments: merged?.setup.departments ?? [],
      flow: flowOfLine(file?.line ?? docs.flow.line),
    }),
    ...against.problems,
  ];
  const shownRead: ChosenRead | null =
    problems.length > 0
      ? { kind: 'refused', problems }
      : read?.kind === 'read' && !file
        ? null
        : read;
  const changes = file && problems.length === 0 ? changedItems(config, file) : [];
  const step = stepName(
    flowOfLine(file?.line ?? docs.flow.line),
    i18n.language as Language,
    stateWord,
  );
  /** The file chosen last: a read that ends after another choice is not of it and is dropped. */
  const chosenLast = useRef<File | null>(null);
  const choose = (picked: File | null) => {
    chosenLast.current = picked;
    setStop(null);
    setSaved(null);
    if (picked === null) setRead(null);
    else
      void readChosen(picked).then((result) => {
        if (chosenLast.current !== picked) return;
        setChosen((count) => count + 1);
        setRead(result);
      });
  };
  const drop = () => {
    chosenLast.current = null;
    setStop(null);
    setRead(null);
    setCleared((count) => count + 1);
  };

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (read?.kind !== 'read' || file === null || changes.length === 0) return;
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
      put(now);
      drop();
      setSaved('saved');
    } else {
      // Nothing is rolled back: what saved stays, and every part is read again to compare the file anew.
      put(now);
      // A file chosen while the save ran stays as it was chosen.
      if (copied.length > 0)
        setRead((held) => (held === read ? withoutPictures(read, copied) : held));
      setStop(stopped);
      // The clients the file's pictures name are read again with them.
      if (!signedOut && (await check())) setChosen((count) => count + 1);
    }
  }

  const message =
    stop === null ? undefined : (
      <FormMessage kind={stop.why === 'conflict' ? 'warning' : 'error'}>
        {stop.saved.length > 0 || stop.copied.length > 0
          ? `${t('settings.file.savedParts', {
              saved: [
                ...stop.saved.map((part) => partName(t, part)),
                ...stop.copied.map((picture) => pictureName(t, picture)),
              ].join(', '),
            })} `
          : ''}
        {t(STOPPED[stop.why], { part: partName(t, stop.part) })}
      </FormMessage>
    );

  return (
    <TicksPage
      title={t('operator.settingsFile')}
      back={{ href: companyAddress(client.code), children: client.name }}
      saved={saved === 'saved'}
      message={message}
      changed={changes.map((change) => changeName(t, change, step))}
      busy={busy}
      onUndo={drop}
      onSubmit={(event) => void save(event)}
    >
      <SettingsFile
        key={cleared}
        step={step}
        config={config}
        namesPeople={Object.values(docs.presses.presses).some(({ people }) => people > 0)}
        code={client.code}
        read={shownRead}
        pictures={against.rows}
        failed={sources.status === 'failed'}
        onChoose={choose}
      />
    </TicksPage>
  );
}
