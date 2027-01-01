import {
  type ActionId,
  type ActivityEntry,
  ENTRIES_MAX,
  type FlowMoved,
  personActorId,
  ROOT_ACTOR,
  withoutDriverNote,
} from '@credo/shared';
import type { FastifyRequest } from 'fastify';
import { conflict } from './errors';
import { answered, type Changed, type Doc } from './records/whole';

declare module 'fastify' {
  interface FastifyContextConfig {
    /** The action a route's change writes to the activity log: set on a route that changes data. */
    audit?: ActionId;
    /** The reason a route that posts, puts or deletes yet writes no entry: it changes no client's
     * data. The route-list test tells a forgotten route from a chosen one by it. */
    exempt?: string;
  }
}

/** What a route declares about the change it made: the hook adds the client, unless the route names
 * another, the time and the send. */
export type Declared = Pick<ActivityEntry, 'actorId' | 'action' | 'memo'> & {
  targetId?: string;
  clientId?: string;
};

/** The two messages that say an activity entry was lost: the log is not configured, or the write
 * failed. The one home: the hook logs from it, and the stack's lost-entry filter (`ops/env.yml`)
 * counts exactly these, which `ops/test.sh` holds by asking the product for them. */
export const LOST_ENTRY_MESSAGES = {
  notConfigured: 'audit entry lost: the log is not configured',
  failed: 'audit entry lost',
} as const;

/** Who an entry names: `employee.<id>`, or `root` (the root has no employee id). Three kinds
 * cannot collide, `operator.<id>` being the third. */
const actorOf = (who: { employeeId?: string | null }) =>
  who.employeeId ? personActorId(who.employeeId) : ROOT_ACTOR;

/** A person signed in to a client: the entry's actor, and the name as shown now. */
export const personOf = (who: { employeeId?: string | null; name: string }) => ({
  actorId: actorOf(who),
  by: who.name,
});

/** What a client reads as the one who made an operator's change, never the operator's name (the
 * human, 2026-12-06: "display as `system` on activity log"). */
const SYSTEM = 'system';

/** An operator signed in: the actor keeps which operator it was (credo's own trace), the `by` the
 * client reads is `system`. */
export const operatorOf = (operator: { id: string; name: string }) => ({
  actorId: `operator.${operator.id}`,
  by: SYSTEM,
});

/** The entry a route declares, as it stands now. */
export type Entry = {
  /** The record the change is to, once the route knows it (a create mints its id late). */
  target: (id: string) => void;
  /** The change landed: the record before it (none for a create) and after. A memo never holds a
   * password, a hash or a photo's bytes: those routes pass none. A delivery's memo for its driver is taken
   * off here, from every record a memo holds. */
  saved: (before: unknown, after: unknown) => void;
  /** The records a press moved besides its own and the rules it passed, in the press's entry. */
  flowed: (flow: { moved: FlowMoved[]; passed: string[] }) => void;
  /** An import landed: one entry for each record it created, in place of the call's own. */
  created: (records: { id: string }[]) => void;
  /** A change to many records landed: one entry for each, in place of the call's own, each with the
   * record before it and after, and its own action where it is not the route's. It keeps what `beside`
   * said, in either order; said again, it replaces what `many` or `created` said before. */
  many: (changes: Change[]) => void;
  /** Entries beside the call's own, one for each record the call changed besides, each under its own action
   * and target, in the call's person, with what its record was before and after and the memo's `extra` (the
   * rest of the call's entry is not repeated). They are added to the call's own entry, or to the ones `many`
   * or `created` gave in its place, in either order; the whole call holds at most `ENTRIES_MAX`, and one line
   * of the log says how many were left out. Said again, they replace those `beside` said before: never twice. */
  beside: (changes: Beside[]) => void;
};

/** One record's own entry beside a call's: what `many` gives a record, with the memo's extra marks. */
type Beside = Change & { action: ActionId; extra?: Record<string, unknown> };

/** One record's part in a change to many: the entry it is given. */
export type Change = { id: string; before: unknown; after: unknown; action?: ActionId };

/** Declares the route's entry at its top, once the person is known, in its refused form: the
 * outcome and no `after`. The route marks it as standing at its write, so the hook sends the
 * outcome the change had. The action is the route's own `config.audit`. */
export function declare(
  request: FastifyRequest,
  actor: { actorId: string; by: string },
  targetId?: string,
  clientId?: string,
): Entry {
  const action = request.routeOptions.config.audit as ActionId;
  const entry: Declared = {
    actorId: actor.actorId,
    action,
    targetId,
    clientId,
    memo: { by: actor.by, before: null, outcome: 'refused' },
  };
  request.audit = [entry];
  let flowed: Record<string, unknown> = {};
  // The call's own entry (or what `many` gave in its place) and what `beside` gave, written together.
  let main: Declared[] = [entry];
  let besides: Declared[] = [];
  const write = () => {
    request.audit = [...main, ...besides];
  };
  const many = (changes: Change[]) => {
    main = changes.map(({ id, before, after, action: own = action }) => ({
      ...entry,
      action: own,
      targetId: id,
      memo: {
        by: actor.by,
        before: withoutDriverNote(before),
        after: withoutDriverNote(after),
        outcome: 'saved',
      },
    }));
    write();
  };
  return {
    target: (id) => {
      entry.targetId = id;
    },
    saved: (before, after) => {
      entry.memo = {
        by: actor.by,
        before: withoutDriverNote(before),
        after: withoutDriverNote(after),
        outcome: 'saved',
        ...flowed,
      };
    },
    flowed: ({ moved, passed }) => {
      flowed = moved.length || passed.length ? { moved, passed } : {};
      if (entry.memo.outcome === 'saved') entry.memo = { ...entry.memo, ...flowed };
    },
    created: (records) =>
      many(records.map((record) => ({ id: record.id, before: null, after: record }))),
    many,
    beside: (changes) => {
      const room = Math.max(ENTRIES_MAX - main.length, 0);
      if (changes.length > room) {
        request.log.warn(
          { action, left: changes.length - room },
          'audit entries over the one call left out',
        );
      }
      besides = changes.slice(0, room).map(({ id, before, after, action: own, extra }) => ({
        ...entry,
        action: own,
        targetId: id,
        memo: {
          by: actor.by,
          before: withoutDriverNote(before),
          after: withoutDriverNote(after),
          outcome: 'saved' as const,
          ...extra,
        },
      }));
      write();
    },
  };
}

/** What a save answers: its record as the list now keeps it, with how the list moved; and the save's
 * entry, none where the record stood already as the save leaves it and nothing was written. */
export function entered<R>(
  request: FastifyRequest,
  entry: Entry,
  { answer: was, put: [doc = was], copy }: Changed<R, Doc<R>>,
) {
  if (doc === was) request.audit = [];
  else entry.saved(was.record, doc.record);
  return { ...answered(doc), copy };
}

/** An add pressed again after its answer was lost, whose id is a record the list holds: it enters
 * nothing, in either case. Where the record holds what was sent it is the answer, as it stands; else a
 * 409 that carries it, so the page can show what was saved. */
export function pressedAgain<C>(request: FastifyRequest, current: C, same: boolean): C {
  request.audit = [];
  if (!same) throw conflict(current);
  return current;
}
