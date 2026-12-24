import { z } from 'zod';
import { flowKeySchema, type FlowConfig, statusStages } from './flow-config';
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
  /** A draft confirmed; `given`: with a driver and a day, which is the give as well. */
  | { press: 'confirm'; given: boolean }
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
      return press.given ? ['order/confirmed', 'request/waiting'] : ['order/confirmed'];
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
 * or a person it names who may see the record. */
export function mayStep(list: PressList | undefined, who: PressWho, press: Press): boolean {
  const { right, sees } = pressRight(press);
  if (list === undefined) return can(who, right);
  return who.root || (can(who, sees) && namedBy(list, who));
}

/** Whether this person may make a press: asked by the server, the page and the fake alike. */
export const mayPress = (
  presses: Presses | undefined,
  flow: FlowConfig,
  who: PressWho,
  press: Press,
): boolean => stepsAsked(flow, press).every((step) => mayStep(presses?.[step], who, press));

/** Whether a company limits any step at all. */
export const limitsPresses = (presses: Presses | undefined): presses is Presses =>
  presses !== undefined && Object.keys(presses).length > 0;

/** The lists as one person's device is sent them: of those left out of a department, the reader alone. */
export const pressesSentTo = (presses: Presses, reader: string | null | undefined): Presses =>
  Object.fromEntries(
    Object.entries(presses).map(([step, list]) => [
      step,
      { ...list, without: list.without.filter((id) => id === reader) },
    ]),
  );
