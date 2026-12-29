import {
  can,
  type ClientPresses,
  type Employee,
  FLOW_KINDS,
  type FlowConfig,
  givenAt,
  type Language,
  layersOf,
  namedBy,
  outsideSentAt,
  type PermissionId,
  type Press,
  type PressList,
  pressRight,
  type Presses,
  resolvePermissions,
  type StaffSetup,
  statusAct,
  statusWord,
} from '@credo/shared';
import type { TFunction } from 'i18next';
import type { CopyData } from './copies';
import { flowPath, type FlowStep } from './flowView';
import { named, shortOf } from './presses';

type Staff = NonNullable<CopyData['staff']>;
type Kind = 'order' | 'request';

/** What the root's page says of who presses one step: the list it shows and saves (`key`, with the press it
 * is judged for). */
export type StepAsk = {
  key: string;
  press: Press;
  /** The delivery note's own driver presses it whatever a list says. */
  driver?: boolean;
};

const listed = (kind: Kind, status: string, press: Press): StepAsk => ({
  key: `${kind}/${status}`,
  press,
});

/** Which list a step of a company's path shows, or none for a step no press reaches.
 * The give's list has one home: at the order's `given` step where the company named one, else at the
 * note's first step. */
export function stepAsk(flow: FlowConfig, kind: Kind, step: FlowStep): StepAsk | null {
  const given = givenAt(flow);
  const give = { key: 'request/waiting', press: { press: 'send' } } as const;
  if (kind === 'order') {
    if (step.key === given) return give;
    // "the goods left" is the note's step, and so is its list
    if (step.key === 'left') return null;
    switch (step.key) {
      case 'confirmed':
        return listed(kind, step.key, { press: 'confirm' });
      case 'draft':
        return listed(kind, step.key, { press: 'reopen' });
      case 'cancelled':
        return listed(kind, step.key, { press: 'cancel' });
      case 'fulfilled':
        // the counter's hand-over and a carrier's delivery are a person's presses
        return listed(kind, step.key, { press: 'outsideDone' });
    }
    return step.pressed || step.key === outsideSentAt(flow)
      ? listed(kind, step.key, { press: 'move', kind, to: step.key })
      : null;
  }
  switch (step.key) {
    case 'waiting':
      return given === undefined ? give : null;
    case 'delivered':
      return { ...listed(kind, step.key, { press: 'delivered' }), driver: true };
    case 'cancelled':
      return listed(kind, step.key, { press: 'cancelNote' });
  }
  return step.pressed
    ? { ...listed(kind, step.key, { press: 'move', kind, to: step.key }), driver: true }
    : null;
}

/** The press a step's line names: where no press leads to the step, or two presses stand at it (`named`), the line
 * says which press its list is for. The give's is always named: the note's first step also has the way back to
 * it, which is another press. */
export const namedPress = (step: FlowStep, words: string, { press }: Press, named = false) =>
  named || press === 'send' || !step.pressed ? words : undefined;

/** Who a step with no list is for, as words: everybody with the right; the note's driver alone for the report of
 * a delivery, which has no right of its own. */
export const unlistedWords = (press: Press, t: TFunction) =>
  t(press.press === 'delivered' ? 'flow.who.driverOnly' : 'flow.who.everybody');

/** What else a step's line says of who presses it, whoever reads it: the note's own driver, where the line does
 * not already name them alone. */
export const stepNotes = (ask: StepAsk, presses: Presses | ClientPresses, t: TFunction) =>
  ask.driver && !(ask.press.press === 'delivered' && !presses[ask.key])
    ? [t('flow.who.driver')]
    : [];

/** The words of the button a step's list is for, as the pages say it. */
export function pressWords(
  flow: FlowConfig,
  kind: Kind,
  step: FlowStep,
  press: Press,
  {
    t,
    language,
    name,
    giveAct,
  }: { t: TFunction; language: Language; name: string; giveAct?: string | undefined },
): string {
  const actAt = (status: string) => statusAct(flow, kind, status, language)?.trim() || undefined;
  switch (press.press) {
    case 'send': {
      const given = givenAt(flow);
      return (
        (given && statusAct(flow, 'order', given, language)?.trim()) ||
        giveAct ||
        t('orders.confirm')
      );
    }
    case 'confirm':
      return actAt(step.key) ?? t('orders.confirmAlone');
    case 'reopen':
      return actAt(step.key) ?? t('flow.button.order.reopen');
    case 'cancel':
      return actAt(step.key) ?? t('flow.button.order.cancel');
    case 'cancelNote':
      return actAt(step.key) ?? t('flow.button.request.cancel');
    case 'delivered':
      return actAt(step.key) ?? t('flow.button.request.deliver');
    case 'outsideDone':
      return actAt(step.key) ?? t('orders.outsideDone');
    default:
      return actAt(step.key) ?? t('orders.nextTo', { status: name });
  }
}

/** Whether the order's own end, pressed for a carrier or at the counter, bears the button name the note's report
 * of the delivery bears too: two lines of one step then read alike, so the order's says when it is used. */
export function sameAsDelivered(
  flow: FlowConfig,
  button: string,
  { t, language }: { t: TFunction; language: Language },
): boolean {
  const note = statusAct(flow, 'request', 'delivered', language)?.trim();
  return button === (note || t('flow.button.request.deliver'));
}

/** Who a step's line says may press: `unlisted` where it has no list, the owner where the list
 * names nobody left, else its departments and people, those left out after them. */
export function whoSaid(
  list: PressList | undefined,
  staff: Staff,
  t: TFunction,
  unlisted: string,
): { who: string; nobodyLeft: boolean } {
  if (list === undefined) return { who: unlisted, nobodyLeft: false };
  const said = named(list, staff);
  if (said.length === 0) {
    return {
      who: t('flow.who.owner'),
      nobodyLeft: list.departments.length + list.people.length > 0,
    };
  }
  const out = staff.people
    .map(({ employee }) => employee)
    .filter(
      ({ id, archived, department }) =>
        !archived &&
        list.without.includes(id) &&
        !!department &&
        list.departments.includes(department.id),
    )
    .map(shortOf);
  const names = said.join(', ');
  return {
    who: out.length === 0 ? names : `${names}, ${t('flow.who.without', { names: out.join(', ') })}`,
    nobodyLeft: false,
  };
}

/** The same line for who has no staff to name (credo's console): the departments by name, the people as counts. */
export function whoCounted(
  list: ClientPresses[string] | undefined,
  departments: readonly { id?: string | undefined; name: string }[],
  t: TFunction,
  unlisted: string,
): { who: string; nobodyLeft: boolean } {
  if (list === undefined) return { who: unlisted, nobodyLeft: false };
  const counted = (count: number) => t('flow.who.members', { count });
  const units = departments
    .filter(({ id }) => id !== undefined && list.departments.includes(id))
    .map(({ name }) => name);
  const people = list.people > 0 ? [counted(list.people)] : [];
  if (units.length + people.length === 0) {
    return { who: t('flow.who.owner'), nobodyLeft: list.departments.length > 0 };
  }
  const names = [...units, ...people].join(', ');
  return {
    who:
      units.length > 0 && list.without > 0
        ? `${names}, ${t('flow.who.without', { names: counted(list.without) })}`
        : names,
    nobodyLeft: false,
  };
}

/** What a step's line and its sheet say of the press it lists, for the root's page and the console's alike:
 * the step's list among `presses`, its button's words, whether the order's end bears the report's button name
 * (`twin`), the sheet's title and the kind of record the press is made on. None for a step that shows no list. */
export function stepSaid<List>(
  flow: FlowConfig,
  kind: Kind,
  step: FlowStep,
  presses: Readonly<Record<string, List>>,
  {
    t,
    language,
    stateWord,
    giveAct,
  }: {
    t: TFunction;
    language: Language;
    stateWord: (key: string) => string;
    giveAct?: string | undefined;
  },
) {
  const ask = stepAsk(flow, kind, step);
  if (!ask) return null;
  const { key, press } = ask;
  const name = statusWord(flow, kind, step.key, language) ?? stateWord(step.key);
  const button = pressWords(flow, kind, step, press, { t, language, name, giveAct });
  const twin = press.press === 'outsideDone' && sameAsDelivered(flow, button, { t, language });
  const record: Kind = pressRight(press).sees === 'deliveries.canView' ? 'request' : 'order';
  return {
    ask,
    list: presses[key],
    button,
    twin,
    title: t(twin ? 'flow.who.titleOutside' : 'flow.who.title', { button }),
    record,
  };
}

/** Whether a person may make a press as far as their rights go: they see its records, or the note's driver
 * presses it (`driver`) and they may deliver, so that it is theirs on their own notes. */
const reaches = (who: Parameters<typeof can>[0], sees: PermissionId, driver?: boolean) =>
  can(who, sees) || (!!driver && can(who, 'deliveries.canDeliver'));

/** The working people but the owner, each with whether they may see the records a press is made on, or deliver
 * where the note's driver makes it. */
export function pressPeople(staff: Staff, sees: PermissionId, driver?: boolean) {
  return staff.people
    .map(({ employee }) => employee)
    .filter(({ archived, owner }) => !archived && !owner)
    .map(({ id, name, shortName, department, position, permissions }) => ({
      id,
      name,
      short: shortOf({ name, shortName }),
      department: department?.id ?? null,
      sees: reaches(
        {
          root: false,
          permissions: resolvePermissions(
            layersOf(staff.setup, {
              departmentId: department?.id,
              positionId: position?.id,
              own: permissions,
            }),
          ),
        },
        sees,
        driver,
      ),
    }));
}
export type PressPerson = ReturnType<typeof pressPeople>[number];

/** The people a list names who cannot see the records, so cannot press. */
export const blocked = (
  list: PressList,
  staff: Staff,
  press: Press,
  driver?: boolean,
): PressPerson[] =>
  pressPeople(staff, pressRight(press).sees, driver).filter(
    (one) =>
      !one.sees &&
      namedBy(list, {
        root: false,
        permissions: {},
        employeeId: one.id,
        department: one.department,
      }),
  );

/** The steps whose lists name a person who may see the records, each by its button's words, in the path's order. */
export function stepsOfPerson(
  flow: FlowConfig,
  presses: Presses,
  person: Employee,
  setup: StaffSetup,
  words: {
    t: TFunction;
    language: Language;
    stateWord: (key: string) => string;
    /** The line's words for the give, where the order takes no step of its own for it. */
    giveAct?: string | undefined;
  },
): string[] {
  const permissions = resolvePermissions(
    layersOf(setup, {
      departmentId: person.department?.id,
      positionId: person.position?.id,
      own: person.permissions,
    }),
  );
  const who = {
    root: false,
    permissions,
    employeeId: person.id,
    department: person.department?.id,
  };
  return (Object.keys(FLOW_KINDS) as ('order' | 'request')[]).flatMap((kind) => {
    const { steps, exits } = flowPath(FLOW_KINDS, flow, kind);
    return [...steps, ...exits].flatMap((step) => {
      const ask = stepAsk(flow, kind, step);
      const list = ask && presses[ask.key];
      if (!ask || !list || !namedBy(list, who)) return [];
      if (!reaches(who, pressRight(ask.press).sees, ask.driver)) return [];
      const name = statusWord(flow, kind, step.key, words.language) ?? words.stateWord(step.key);
      return [pressWords(flow, kind, step, ask.press, { ...words, name })];
    });
  });
}
