import {
  avatarLetters,
  type Language,
  type OwnAction,
  type PersonAction,
  type Employee,
  notNamed,
  type PersonLine,
  type Ref,
} from '@credo/shared';
import { Anchor, Group, Stack, Text } from '@mantine/core';
import { IconHistory } from '@tabler/icons-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ActionButton } from '../components/atoms/ActionButton';
import { ActList, type ActKind, type ActLine } from '../components/atoms/ActList';
import { PersonAvatar } from '../components/atoms/PersonAvatar';
import { FINGER_PRESS, RecordCode } from '../components/atoms/RecordCode';
import { FormMessage } from '../components/molecules/FormMessage';
import { SectionCard } from '../components/organisms/SectionCard';
import { ICON_SIZES, PHONE_QUERY, PRESS_QUERY, TYPE } from '../design-system/tokens';
import { dayOf, minuteOf, nearDay } from '../day';
import { useMatches } from '../useMatches';
import { type PageProps, refusal, useLoad } from '../page';
import { PERSONAL_WORDS } from '../sees';

/** What each act reads as, in the dictionary. */
const DID = {
  'employee.create': 'history.did.create',
  'employee.import': 'history.did.import',
  'employee.save': 'history.did.save',
  'employee.archive': 'history.did.archive',
  'employee.restore': 'history.did.restore',
  'employee.delete': 'history.did.delete',
  'employee.password': 'history.did.password',
  'employee.code': 'history.did.code',
  'employee.photo': 'history.did.photo',
  'employee.email': 'history.did.email',
  'employee.qr': 'history.did.qr',
  'employee.invite': 'history.did.invite',
  'employee.passkey': 'history.did.passkey',
  'employee.passkeyRemove': 'history.did.passkeyRemove',
  'employee.passkeysRemove': 'history.did.passkeysRemove',
} as const satisfies Record<PersonAction, string>;

/** What each act of a person's own that is no act on a person reads as, in the dictionary. */
const BY = {
  'customer.save': 'history.by.customerSave',
  'customer.create': 'history.by.customerCreate',
  'customer.import': 'history.by.customerImport',
  'customer.delete': 'history.by.customerDelete',
  'product.save': 'history.by.productSave',
  'product.create': 'history.by.productCreate',
  'product.import': 'history.by.productImport',
  'product.delete': 'history.by.productDelete',
  'product.count': 'history.by.productCount',
  'product.receive': 'history.by.productReceive',
  'order.create': 'history.by.orderCreate',
  'order.save': 'history.by.orderSave',
  'order.confirm': 'history.by.orderConfirm',
  'order.send': 'history.by.orderSend',
  'order.cancel': 'history.by.orderCancel',
  'order.reopen': 'history.by.orderReopen',
  'order.status': 'history.by.orderStatus',
  'order.received-back': 'history.by.orderReceivedBack',
  'order.correct': 'history.by.orderCorrect',
  'order.seen': 'history.by.orderSeen',
  'order.urgent': 'history.by.orderUrgent',
  'order.return': 'history.by.orderReturn',
  'order.payment': 'history.by.orderPayment',
  'order.paymentCancel': 'history.by.orderPaymentCancel',
  'order.outside': 'history.by.orderOutside',
  'order.outside-done': 'history.by.orderOutsideDone',
  'order.delivered': 'history.by.orderDelivered',
  'delivery.deliver': 'history.by.deliveryDeliver',
  'delivery.cancel': 'history.by.deliveryCancel',
  'delivery.day': 'history.by.deliveryDay',
  'delivery.seen': 'history.by.deliverySeen',
  'delivery.status': 'history.by.deliveryStatus',
  'delivery.photo': 'history.by.deliveryPhoto',
  'reconciliation.close': 'history.by.reconciliationClose',
  'staff.setup': 'history.by.staffSetup',
  'customer.setup': 'history.by.customerSetup',
  'product.setup': 'history.by.productSetup',
  'order.setup': 'history.by.orderSetup',
  'delivery.setup': 'history.by.deliverySetup',
  'flow.setup': 'history.by.flowSetup',
  'config.save': 'history.by.configSave',
  'config.picture': 'history.by.configPicture',
} as const;

/** What each act a person did reads as: an act on a person in the words of the other side. */
const OWN = { ...DID, ...BY } as const satisfies Record<OwnAction, string>;

/** What each field a save changed is called on the person's page. */
const FIELD = {
  name: 'person.name',
  code: 'person.code',
  shortName: 'person.shortName',
  department: 'person.department',
  position: 'person.position',
  ...PERSONAL_WORDS,
  phone: 'person.phone',
  personalPhone: 'person.personalPhone',
  note: 'person.note',
  permissions: 'person.permissions',
} as const;

/** The kind of act, which picks the row's icon. */
const KIND: Record<OwnAction, ActKind> = {
  'employee.create': 'person',
  'employee.import': 'person',
  'employee.save': 'person',
  'employee.archive': 'person',
  'employee.restore': 'person',
  'employee.delete': 'person',
  'employee.password': 'key',
  'employee.code': 'key',
  'employee.photo': 'person',
  'employee.email': 'key',
  'employee.qr': 'key',
  'employee.invite': 'key',
  'employee.passkey': 'key',
  'employee.passkeyRemove': 'key',
  'employee.passkeysRemove': 'key',
  'customer.save': 'customer',
  'customer.create': 'customer',
  'customer.import': 'customer',
  'customer.delete': 'customer',
  'product.save': 'product',
  'product.create': 'product',
  'product.import': 'product',
  'product.delete': 'product',
  'product.count': 'product',
  'product.receive': 'product',
  'order.create': 'order',
  'order.save': 'order',
  'order.confirm': 'order',
  'order.send': 'order',
  'order.cancel': 'order',
  'order.reopen': 'order',
  'order.status': 'order',
  'order.received-back': 'order',
  'order.correct': 'order',
  'order.seen': 'order',
  'order.urgent': 'order',
  'order.return': 'order',
  'order.payment': 'order',
  'order.paymentCancel': 'order',
  'order.outside': 'order',
  'order.outside-done': 'order',
  'order.delivered': 'order',
  'delivery.deliver': 'delivery',
  'delivery.cancel': 'delivery',
  'delivery.day': 'delivery',
  'delivery.seen': 'delivery',
  'delivery.status': 'delivery',
  'delivery.photo': 'delivery',
  'reconciliation.close': 'delivery',
  'staff.setup': 'setting',
  'customer.setup': 'setting',
  'product.setup': 'setting',
  'order.setup': 'setting',
  'delivery.setup': 'setting',
  'flow.setup': 'setting',
  'config.save': 'setting',
  'config.picture': 'setting',
};

/** The day a line falls on as its heading reads ("Today", "Yesterday", else the date in the language's own writing) and its time to the minute, drawn by the day's own words. */
export function useStamp(today: string) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  return (at: string) => {
    const when = Date.parse(at);
    const near = nearDay(when, Date.parse(`${today}T12:00:00`));
    return {
      day: near === null ? dayOf(when, language) : t(`history.${near}`),
      time: <span data-testid="history-when">{minuteOf(when, language)}</span>,
    };
  };
}

/** The sentence of the fields a save changed, none for an act that changed nothing. */
function useChanged() {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  return (changed: PersonLine['changed']) => {
    // a field this page has no word for (one a newer release added) is left out of the sentence
    const fields = (changed ?? [])
      .flatMap((name) => {
        if (typeof name !== 'string') return [name.label[language]];
        const word = (FIELD as Record<string, (typeof FIELD)[keyof typeof FIELD] | undefined>)[
          name
        ];
        return word === undefined ? [] : [t(word)];
      })
      .join(', ');
    return fields === '' ? undefined : t('history.changed', { fields });
  };
}

/** A person an act names: the joining word, their small letter and their name, a link to their page
 * where the page holds them (on a phone no link: the row is the press). */
export function Named({
  word,
  name,
  to,
  nameless,
}: {
  word: string;
  name: string;
  to?: string;
  /** The person is not named yet: the person icon stands for their letter. */
  nameless?: boolean;
}) {
  const phone = useMatches(null, PHONE_QUERY);
  const finger = useMatches(null, PRESS_QUERY);
  return (
    <Group gap="xs" wrap="nowrap">
      <Text {...TYPE.caption}>{word}</Text>
      <PersonAvatar name={name} letters={avatarLetters(name)} nameless={nameless} place="row" />
      {to === undefined || phone ? (
        <Text {...TYPE.bodyStrong}>{name}</Text>
      ) : (
        <Anchor
          component={Link}
          to={to}
          {...TYPE.bodyStrong}
          style={finger ? FINGER_PRESS : undefined}
        >
          {name}
        </Anchor>
      )}
    </Group>
  );
}

/** The page of a record an act was on, inside the app. */
const pageOf = ({ kind, id, day }: Ref) => {
  switch (kind) {
    case 'order':
      return `/orders/${id}`;
    case 'delivery':
      return `/deliveries/${id}`;
    case 'driverDay':
      return `/deliveries/${day}/drivers/${id}`;
    case 'customer':
      return `/customers/${id}`;
    case 'product':
      return `/products/${id}`;
    default:
      // a kind a newer release added: its code is drawn, with no link
      return undefined;
  }
};

/** One row of the history, whichever side it came from: the act, who did it (an act done to the
 * person) or whom it was on (an act the person did on another), the time. */
type Row = {
  id: string;
  at: string;
  action: OwnAction;
  changed?: PersonLine['changed'];
  by?: string;
  target?: string;
  ref?: Ref;
};

function useRows(today: string) {
  const { t } = useTranslation();
  const changedOf = useChanged();
  const stamp = useStamp(today);
  // On a phone the row is the press, so its code is the code face in the text's colour, no link's.
  const phone = useMatches(null, PHONE_QUERY);
  const known: Record<string, (typeof OWN)[OwnAction] | undefined> = OWN;
  // a line whose act this page has no word for (one a newer release added) is left out
  return (rows: Row[], nameOf: (id: string) => Pick<Employee, 'name' | 'code'> | null): ActLine[] =>
    rows
      .filter((row) => known[row.action] !== undefined)
      .map((row) => {
        const found = row.target === undefined ? null : nameOf(row.target);
        const name = found?.name ?? null;
        const { day, time } = stamp(row.at);
        // A deleted customer's or product's page is gone: its code is drawn as words, no link and no press.
        const gone = row.action === 'customer.delete' || row.action === 'product.delete';
        const to =
          row.by !== undefined
            ? undefined
            : name !== null
              ? `/staff/${row.target}`
              : row.ref !== undefined && !gone
                ? pageOf(row.ref)
                : undefined;
        return {
          id: row.id,
          kind: KIND[row.action],
          title: t(OWN[row.action]),
          changed: changedOf(row.changed),
          at: time,
          day,
          to,
          object:
            row.by !== undefined ? (
              <Named word={t('history.byWho')} name={row.by} />
            ) : name !== null ? (
              <Named
                word={t('history.for')}
                name={name}
                nameless={notNamed(found!)}
                to={`/staff/${row.target}`}
              />
            ) : row.ref !== undefined ? (
              <RecordCode code={row.ref.code} to={phone || gone ? undefined : pageOf(row.ref)} />
            ) : undefined,
        };
      });
}

/** The lines read after the first page, and the cursor of the page after them. */
type More<Line> = { lines: Line[]; next: string | null; reached?: string };

/** One source of the history, read when the history is first shown: the first page, the pages asked
 * after it, and the cursor of the one after those. */
function useSource<Line extends { id: string }>(
  loadKey: string[],
  page: PageProps,
  read: (...after: [] | [string]) => Promise<More<Line>>,
) {
  const first = useLoad(loadKey, () => read(), page);
  const [more, setMore] = useState<More<Line> | null>(null);
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);
  const lines = first.data === null ? [] : [...first.data.lines, ...(more?.lines ?? [])];
  const next = first.data === null ? null : more ? more.next : first.data.next;
  // How far back the log was read, whether or not what it read gave a line.
  const reached = first.data === null ? undefined : more ? more.reached : first.data.reached;
  async function ask() {
    /* v8 ignore next -- unreachable: the button is drawn only while a side has a page left, and it asks that side */
    if (next === null) return;
    setAsking(true);
    setFailed(false);
    try {
      const reply = await read(next);
      setMore({
        lines: [...(more?.lines ?? []), ...reply.lines],
        next: reply.next,
        reached: reply.reached,
      });
    } catch (error) {
      refusal(error, page);
      setFailed(true);
    }
    setAsking(false);
  }
  return { status: first.status, reload: first.reload, lines, next, reached, asking, failed, ask };
}

/** The time a source is read back to: the oldest entry of the log it read, which a run of entries
 * giving no line (a driver's day closings) leaves older than its last line; a back end that does not
 * say falls back to its oldest loaded line, none loaded yet at the far future (so nothing shows before
 * it is), and no limit for a source with no page left. */
function boundOf(source: { lines: { at: string }[]; next: string | null; reached?: string }) {
  if (source.next === null) return -Infinity;
  const read = source.reached ?? source.lines.at(-1)?.at;
  return read === undefined ? Infinity : Date.parse(read);
}

/**
 * A person's history in one list, newest first: what was done to them (who did it) and what they did
 * (to whom) together. Each side is paged on its own cursor, so the list shows no line older than what
 * both sides have loaded; "more" asks the next page of the side that stops the list. An entry both
 * sides hold, an act on themself, shows once. The names of the people an act was on come from
 * `nameOf`, from the staff copy the page already holds; one it lacks shows the act alone.
 */
export function HistoryView({
  page,
  id,
  version,
  nameOf,
}: {
  page: PageProps;
  id: string;
  /** The version the person is at: a save reads the history again. */
  version: string;
  nameOf: (id: string) => Pick<Employee, 'name' | 'code'> | null;
}) {
  const { t } = useTranslation();
  const rowsOf = useRows(page.today());
  const to = useSource(['person-history', id, version], page, (...after) =>
    page.api.personHistory(id, ...after),
  );
  const by = useSource(['person-history-by', id, version], page, (...after) =>
    page.api.personHistoryBy(id, ...after),
  );

  const failed = to.status === 'failed' || by.status === 'failed';
  const loading = !failed && (to.status === 'loading' || by.status === 'loading');
  const bounds = { to: boundOf(to), by: boundOf(by) };
  const bound = Math.max(bounds.to, bounds.by);
  const rows = new Map<string, Row>();
  for (const line of to.lines) rows.set(line.id, line);
  for (const line of by.lines) {
    const held = rows.get(line.id);
    if (held === undefined) rows.set(line.id, line);
    else rows.set(line.id, { ...held, by: undefined });
  }
  const shown = [...rows.values()]
    .filter((row) => Date.parse(row.at) >= bound)
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const stopper = bounds.to >= bounds.by ? to : by;
  const asking = to.asking || by.asking;
  const more = to.next !== null || by.next !== null;

  let body: ReactNode;
  if (failed) {
    body = (
      <Stack gap="sm" align="flex-start">
        <FormMessage kind="error">{t('history.failed')}</FormMessage>
        <ActionButton
          meaning="other"
          onClick={() => {
            if (to.status === 'failed') to.reload();
            if (by.status === 'failed') by.reload();
          }}
        >
          {t('history.open')}
        </ActionButton>
      </Stack>
    );
  } else if (loading) {
    body = (
      <ActionButton meaning="other" busy>
        {t('history.open')}
      </ActionButton>
    );
  } else {
    body = (
      <Stack gap="md" align="flex-start" w="100%">
        {shown.length === 0 && !more ? (
          <Text c="dimmed">{t('history.empty')}</Text>
        ) : (
          <ActList acts={rowsOf(shown, nameOf)} />
        )}
        {(to.failed || by.failed) && <FormMessage kind="error">{t('history.failed')}</FormMessage>}
        {more && (
          <ActionButton meaning="other" busy={asking} onClick={() => void stopper.ask()}>
            {t('history.more')}
          </ActionButton>
        )}
      </Stack>
    );
  }

  return (
    <SectionCard
      fold
      bare
      icon={<IconHistory size={ICON_SIZES.inline} />}
      title={t('history.title')}
    >
      {body}
    </SectionCard>
  );
}
