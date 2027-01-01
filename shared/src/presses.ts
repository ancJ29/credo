import { z } from 'zod';
import { statusOf } from './flow';
import { flowKeySchema, type FlowConfig, type FlowRecord, statusStages } from './flow-config';
import { idSchema } from './ids';
import { FLOW_KINDS } from './kinds';
import { givenAt, outsideSentAt } from './orders-flow';
import { can, type PermissionId, type PermissionLayer } from './permissions';
import { tagSchema } from './wire';

// Who may press each step's button: a part of a company's settings record at a version of its own, keyed
// by the step a press leads to. A step with no key asks the right it always asked.

/** The most steps a company may limit, and the most departments and people one step names. */
export const PRESS_LIMITS = { steps: 60, departments: 50, people: 200 } as const;

/** A step: a kind that has stages and one of its statuses, `order/prepared`. */
export const stepKeySchema = z.string().refine((key) => {
  const [kind, status, ...more] = key.split('/');
  return (
    Object.hasOwn(FLOW_KINDS, kind) && flowKeySchema.safeParse(status).success && more.length === 0
  );
}, 'a step');

/** Who presses one step, besides the owner: the people named, and the people of the departments named but
 * for those left out. All empty: the owner alone. */
export const pressListSchema = z.strictObject({
  departments: z.array(idSchema).max(PRESS_LIMITS.departments),
  people: z.array(idSchema).max(PRESS_LIMITS.people),
  without: z.array(idSchema).max(PRESS_LIMITS.people),
});
export type PressList = z.infer<typeof pressListSchema>;

/** One entry a step, within the steps a company may limit. */
const bySteps = <Value extends z.ZodType>(value: Value) =>
  z
    .record(stepKeySchema, value)
    .refine((steps) => Object.keys(steps).length <= PRESS_LIMITS.steps, 'too many steps');

export const pressesSchema = bySteps(pressListSchema);
export type Presses = z.infer<typeof pressesSchema>;

/** The lists as they are saved and the version they were read at: `null` for a company that saved none. */
export const pressesDocSchema = z.strictObject({
  presses: pressesSchema,
  version: tagSchema.nullable(),
});
export type PressesDoc = z.infer<typeof pressesDocSchema>;

/** Saving the lists over the version read: they replace the stored ones whole. */
export const savePressesRequestSchema = z.strictObject({
  presses: pressesSchema,
  version: tagSchema.nullable(),
});
export type SavePressesRequest = z.infer<typeof savePressesRequestSchema>;

// What credo's operator reads and sends: a step's departments, and its people only as counts. No person's
// id goes out to them, and none comes in.

const count = z.int().min(0).max(PRESS_LIMITS.people);

/** The lists as the operator is answered them, and as the log keeps a change of theirs: of each step the
 * departments, how many people are named and how many left out. */
export const clientPressesSchema = bySteps(
  z.strictObject({
    departments: pressListSchema.shape.departments,
    people: count,
    without: count,
  }),
);
export type ClientPresses = z.infer<typeof clientPressesSchema>;
export const clientPressesDocSchema = z.strictObject({
  presses: clientPressesSchema,
  version: tagSchema.nullable(),
});
export type ClientPressesDoc = z.infer<typeof clientPressesDocSchema>;

/** The operator's save over the version read: the steps that keep a list, each with its departments. A step
 * left out of it loses its list. */
export const saveClientPressesRequestSchema = z.strictObject({
  presses: bySteps(pressListSchema.pick({ departments: true })),
  version: tagSchema.nullable(),
});
export type SaveClientPressesRequest = z.infer<typeof saveClientPressesRequestSchema>;

/** The lists as the operator is answered them. */
export const countedPresses = (presses: Presses): ClientPresses =>
  Object.fromEntries(
    Object.entries(presses).map(([step, { departments, people, without }]) => [
      step,
      { departments, people: people.length, without: without.length },
    ]),
  );

/** The operator's departments over the stored lists: each step sent keeps the people it names and leaves
 * out. */
export const withKeptPeople = (
  sent: SaveClientPressesRequest['presses'],
  stored: Presses,
): Presses =>
  Object.fromEntries(
    Object.entries(sent).map(([step, { departments }]) => [
      step,
      {
        departments,
        people: stored[step]?.people ?? [],
        without: stored[step]?.without ?? [],
      },
    ]),
  );

/** A press a person makes on an order or a delivery that moves it to a step. */
export type Press =
  /** A draft confirmed. */
  | { press: 'confirm' }
  | { press: 'send' }
  | { press: 'move'; kind: 'order' | 'request'; to: string }
  | { press: 'reopen' }
  | { press: 'cancel' }
  | { press: 'outside'; how: 'counter' | 'carrier' }
  | { press: 'outsideDone' }
  /** The office marks a waiting delivery delivered in its driver's place. */
  | { press: 'delivered' }
  | { press: 'cancelNote' };

/** The right a press asks on a step with no list, and the right to see that a list's person must hold besides. */
export function pressRight(press: Press): { right: PermissionId; sees: PermissionId } {
  if (press.press === 'cancelNote') {
    return { right: 'deliveries.canDelete', sees: 'deliveries.canView' };
  }
  if (press.press === 'move' && press.kind === 'request') {
    return { right: 'deliveries.canEdit', sees: 'deliveries.canView' };
  }
  return {
    right: press.press === 'cancel' ? 'orders.canDelete' : 'orders.canEdit',
    sees: 'orders.canView',
  };
}

/** The steps whose lists a press asks, every one of which a person must be let by. */
export function stepsAsked(flow: FlowConfig, press: Press): string[] {
  switch (press.press) {
    case 'confirm':
      return ['order/confirmed'];
    case 'send':
      return ['request/waiting'];
    case 'move':
      // the give's list has one home: a plain move of an order to the given step asks it too
      return press.kind === 'order' && press.to === givenAt(flow)
        ? ['request/waiting']
        : [`${press.kind}/${press.to}`];
    case 'reopen':
      return ['order/draft'];
    case 'cancel':
      return ['order/cancelled'];
    case 'outside': {
      if (press.how === 'counter') return ['order/fulfilled'];
      const sent = outsideSentAt(flow);
      // a step "the goods left" is the note's, and so is its list
      if (sent === 'left') return ['request/left'];
      // the give's list has one home: a carrier's send that lands where a give does, or nowhere, asks it
      return [sent === undefined || sent === givenAt(flow) ? 'request/waiting' : `order/${sent}`];
    }
    case 'outsideDone':
      return ['order/fulfilled'];
    case 'delivered':
      return ['request/delivered'];
    case 'cancelNote':
      return ['request/cancelled'];
  }
}

/** The step whose own list no press asks: the order's status the company named as where a give lands, since
 * every press leading there asks the give's list (`request/waiting`). None for a company that named none, or
 * named "confirmed", which the confirm still asks. */
export const unaskedStep = (flow: FlowConfig): string | undefined => {
  const given = givenAt(flow);
  return given === undefined || given === 'confirmed' ? undefined : `order/${given}`;
};

/** Every order step whose own list no press asks: the given one, and "the goods left", asked by the note's. */
export const unaskedSteps = (flow: FlowConfig): Set<string> =>
  new Set(
    [unaskedStep(flow), stepsOf(flow).has('order/left') ? 'order/left' : undefined].filter(
      (step) => step !== undefined,
    ),
  );

/** Every step a company's statuses hold. */
export const stepsOf = (flow: FlowConfig): Set<string> =>
  new Set(
    Object.keys(FLOW_KINDS).flatMap((kind) =>
      [...statusStages(FLOW_KINDS, flow, kind).keys()].map((status) => `${kind}/${status}`),
    ),
  );

/** Who presses, as a press is judged. */
export type PressWho = {
  root: boolean;
  permissions: PermissionLayer;
  employeeId?: string | null;
  /** The person's department's id; none for a person in none. */
  department?: string | null;
};

/** The lists as they are stored: nobody is both named by themselves and left out, and left out wins. */
export const settledPresses = (presses: Presses): Presses =>
  Object.fromEntries(Object.entries(presses).map(([step, list]) => [step, settledList(list)]));

export const settledList = (list: PressList): PressList => ({
  ...list,
  people: list.people.filter((id) => !list.without.includes(id)),
});

/** Whether a list names this person, by their own id or their department's. Left out wins over both. */
export const namedBy = (
  { departments, people, without }: PressList,
  { employeeId, department }: PressWho,
): boolean =>
  !(!!employeeId && without.includes(employeeId)) &&
  ((!!employeeId && people.includes(employeeId)) ||
    (!!department && departments.includes(department)));

/** Whether this person is let by one step of a press: with no list, by today's right; with one, the owner,
 * or a person it names who may see the record. The office's report of a delivery has no right of its own:
 * with no list it is nobody's, the note being its driver's alone. */
export function mayStep(list: PressList | undefined, who: PressWho, press: Press): boolean {
  const { right, sees } = pressRight(press);
  if (list === undefined) return press.press !== 'delivered' && can(who, right);
  return who.root || (can(who, sees) && namedBy(list, who));
}

/** The list one step of a press is judged by. The list at the note's first step is the give's: a note put back
 * there is not given again, so that move keeps the right it always asked. */
export const listAsked = (
  presses: Presses | undefined,
  press: Press,
  step: string,
): PressList | undefined =>
  press.press === 'move' && press.kind === 'request' && step === 'request/waiting'
    ? undefined
    : presses?.[step];

/** A kind's stages that leave its path: every end but the one its records are meant for. */
const exitsOf = (kind: keyof typeof FLOW_KINDS): readonly string[] =>
  FLOW_KINDS[kind].ends.slice(1);

/** A kind's steps from first to last, as its path draws them: stage after stage, each stage's own step
 * and then the company's; no exit, and no step beside the path. */
function pathOf(kind: keyof typeof FLOW_KINDS, flow: FlowConfig): string[] {
  const steps = [...statusStages(FLOW_KINDS, flow, kind)];
  const asides = new Set(
    flow.kinds[kind]?.statuses.filter(({ aside }) => aside).map(({ key }) => key),
  );
  return Object.keys(FLOW_KINDS[kind].stands)
    .filter((stage) => !exitsOf(kind).includes(stage))
    .flatMap((stage) => steps.filter(([, of]) => of === stage).map(([step]) => step))
    .filter((step) => !asides.has(step));
}

/** An order's place on its path; at a step beside it, the place of the step before. -1 off the path. */
function placeOf(flow: FlowConfig, path: string[], order: FlowRecord): number {
  const status = statusOf(FLOW_KINDS, flow, 'order', order);
  const statuses = flow.kinds['order']?.statuses ?? [];
  const at = statuses.findIndex(({ key }) => key === status);
  if (!statuses[at]?.aside) return path.indexOf(status);
  const before = statuses.slice(0, at).findLast(({ key }) => path.includes(key))?.key;
  return path.indexOf(before ?? order.state);
}

/** Where the delivery begins on the order's path: the first of the steps a give and a carrier's send land
 * on, and those a rule takes the order to once its note is on the way or delivered; else the path's end. A
 * note back to waiting or cancelled leads the order back, so its rules say nothing of where goods go. */
function deliveryStart(flow: FlowConfig, path: string[]): number {
  const notes = statusStages(FLOW_KINDS, flow, 'request');
  const reached = flow.rules
    .filter(({ when, then }) => when.kind === 'request' && then.link === 'order')
    .filter(({ when }) => when.status !== 'waiting')
    .filter(({ when }) => !exitsOf('request').includes(notes.get(when.status)!))
    .map(({ then }) => then.status);
  return Math.min(
    path.length - 1,
    ...[givenAt(flow), outsideSentAt(flow), ...reached]
      .map((step) => path.indexOf(step!))
      .filter((at) => at >= 0),
  );
}

/** The place on the path a press passes the steps up to (that place not one of them); 0 for a press that
 * passes none. A give takes the order over the steps up to the one it lands on, that one among them, and
 * where it leaves the order at its step it passes none. */
function passedTo(flow: FlowConfig, path: string[], press: Press): number {
  const given = givenAt(flow);
  const landed = given === undefined ? 0 : path.indexOf(given) + 1;
  switch (press.press) {
    case 'confirm':
      return path.indexOf('confirmed');
    case 'send':
      return landed;
    case 'move':
      // an order's: a note's move is told apart before (`stepsPassed`)
      return Math.max(0, path.indexOf(press.to));
    case 'outside':
      return deliveryStart(flow, path);
    default:
      return 0;
  }
}

/** The key of the list a step of the order's path is asked by: the give's for the step a give lands on. */
const listKey = (flow: FlowConfig, step: string): string =>
  step === givenAt(flow) ? 'request/waiting' : step === 'left' ? 'request/left' : `order/${step}`;

/** The steps a move of a note forward takes its order past, by the company's rule for the status the note
 * moves to: those between, and the one the rule lands the order on where that step's own list is asked (a
 * move by hand asks it; nothing asks the list of the step a give lands on). None for a move back. */
function stepsLed(flow: FlowConfig, to: string, order: FlowRecord, note: FlowRecord): string[] {
  const notes = pathOf('request', flow);
  if (notes.indexOf(to) <= notes.indexOf(statusOf(FLOW_KINDS, flow, 'request', note))) return [];
  const rule = flow.rules.find(
    ({ when, then }) => when.kind === 'request' && when.status === to && then.link === 'order',
  );
  const path = pathOf('order', flow);
  const from = placeOf(flow, path, order);
  const landed = rule ? path.indexOf(rule.then.status) : -1;
  if (from < 0 || landed <= from) return [];
  const own = path[landed] === givenAt(flow) ? landed : landed + 1;
  return path.slice(from + 1, own).map((step) => listKey(flow, step));
}

/** The steps a press takes an order past from where it stands (`at`), each as the key of its list: none for
 * a step back, a cancel, a finish reported, or an order off the path. A note's move takes its order along by
 * a rule, so it is told the note as well. */
export function stepsPassed(
  flow: FlowConfig,
  press: Press,
  at: FlowRecord,
  note?: FlowRecord,
): string[] {
  if (press.press === 'move' && press.kind === 'request') {
    return note ? stepsLed(flow, press.to, at, note) : [];
  }
  const path = pathOf('order', flow);
  const from = placeOf(flow, path, at);
  if (from < 0) return [];
  return path
    .slice(from + 1, Math.max(from + 1, passedTo(flow, path, press)))
    .map((step) => listKey(flow, step));
}

/** Whether nothing a press takes the order past is kept from this person: a passed step with no list asks
 * nothing, one with a list asks its people, who must see the orders. With no record, nothing is passed. */
export const mayPass = (
  presses: Presses | undefined,
  flow: FlowConfig,
  who: PressWho,
  press: Press,
  at: FlowRecord | undefined,
  note?: FlowRecord,
): boolean => {
  if (at === undefined) return true;
  // the steps passed are the order's, whatever was pressed
  const judged: Press =
    press.press === 'move' ? { press: 'move', kind: 'order', to: press.to } : press;
  return stepsPassed(flow, press, at, note).every((step) => {
    const list = presses?.[step];
    return list === undefined || mayStep(list, who, judged);
  });
};

/** Whether this person may make a press on an order standing at `at`: the lists of the steps it asks, and
 * of those it passes. Asked by the server, the page and the fake alike. */
export const mayPress = (
  presses: Presses | undefined,
  flow: FlowConfig,
  who: PressWho,
  press: Press,
  at?: FlowRecord,
  note?: FlowRecord,
): boolean =>
  stepsAsked(flow, press).every((step) => mayStep(listAsked(presses, press, step), who, press)) &&
  mayPass(presses, flow, who, press, at, note);

/** Whether a company limits any step at all. */
export const limitsPresses = (presses: Presses | undefined): presses is Presses =>
  presses !== undefined && Object.keys(presses).length > 0;

/** The lists as one person's device is sent them: of those left out of a department, the reader alone. The
 * owner's whole, so that their page knows a department nobody is left in. */
export const pressesSentTo = (
  presses: Presses,
  reader: Pick<PressWho, 'root' | 'employeeId'> | null | undefined,
): Presses =>
  reader?.root
    ? presses
    : Object.fromEntries(
        Object.entries(presses).map(([step, list]) => [
          step,
          { ...list, without: list.without.filter((id) => id === reader?.employeeId) },
        ]),
      );
