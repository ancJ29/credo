import {
  avatarLetters,
  type Language,
  type OwnAction,
  type OwnLine,
  type PersonAction,
  type PersonLine,
} from '@credo/shared';
import { Anchor, Group, Stack, Text } from '@mantine/core';
import { IconHistory } from '@tabler/icons-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ActionButton } from '../components/atoms/ActionButton';
import { SideSwitch } from '../components/atoms/SideSwitch';
import { ActList, type ActKind, type ActLine } from '../components/atoms/ActList';
import { PersonAvatar } from '../components/atoms/PersonAvatar';
import { FormMessage } from '../components/molecules/FormMessage';
import { SectionCard } from '../components/organisms/SectionCard';
import { TYPE } from '../design-system/tokens';
import { dayOf, minuteOf } from '../day';
import { type PageProps, refusal, useLoad } from '../page';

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
  'employee.passkey': 'history.did.passkey',
  'employee.passkeyRemove': 'history.did.passkeyRemove',
  'employee.passkeysRemove': 'history.did.passkeysRemove',
} as const satisfies Record<PersonAction, string>;

/** What each act of a person's own that is no act on a person reads as, in the dictionary. */
const BY = {
  'customer.save': 'history.by.customerSave',
  'customer.create': 'history.by.customerCreate',
  'customer.import': 'history.by.customerImport',
  'product.save': 'history.by.productSave',
  'product.create': 'history.by.productCreate',
  'product.import': 'history.by.productImport',
  'order.create': 'history.by.orderCreate',
  'order.save': 'history.by.orderSave',
  'order.confirm': 'history.by.orderConfirm',
  'order.send': 'history.by.orderSend',
  'order.cancel': 'history.by.orderCancel',
  'delivery.deliver': 'history.by.deliveryDeliver',
  'delivery.cancel': 'history.by.deliveryCancel',
  'delivery.photo': 'history.by.deliveryPhoto',
  'reconciliation.close': 'history.by.reconciliationClose',
  'staff.setup': 'history.by.staffSetup',
  'config.save': 'history.by.configSave',
  'config.picture': 'history.by.configPicture',
} as const;

/** What each act a person did reads as: an act on a person in the words of the other side. */
const OWN = { ...DID, ...BY } as const satisfies Record<OwnAction, string>;

/** What each field a save changed is called on the person's page. */
const FIELD = {
  name: 'person.name',
  shortName: 'person.shortName',
  idCard: 'fields.idCard',
  licence: 'setup.fieldLicence',
  department: 'person.department',
  position: 'person.position',
  startDate: 'fields.startDate',
  birthDate: 'fields.birthDate',
  address: 'fields.address',
  phone: 'person.phone',
  personalPhone: 'person.personalPhone',
  note: 'person.note',
  permissions: 'person.permissions',
} as const;

/** The side of the history a card shows: what was done to the person, or what the person did. */
type Side = 'to' | 'by';

/** The lines read after the first page, and the cursor of the page after them. */
type More<Line> = { lines: Line[]; next: string | null };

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
  'employee.passkey': 'key',
  'employee.passkeyRemove': 'key',
  'employee.passkeysRemove': 'key',
  'customer.save': 'customer',
  'customer.create': 'customer',
  'customer.import': 'customer',
  'product.save': 'product',
  'product.create': 'product',
  'product.import': 'product',
  'order.create': 'order',
  'order.save': 'order',
  'order.confirm': 'order',
  'order.send': 'order',
  'order.cancel': 'order',
  'delivery.deliver': 'delivery',
  'delivery.cancel': 'delivery',
  'delivery.photo': 'delivery',
  'reconciliation.close': 'delivery',
  'staff.setup': 'setting',
  'config.save': 'setting',
  'config.picture': 'setting',
};

/** The time of a line as the legacy writes it, `13:47 04/12/2026`, drawn by the day's own words. */
function useStamp() {
  const { i18n } = useTranslation();
  const language = i18n.language as Language;
  return (at: string) => {
    const when = Date.parse(at);
    return (
      <span data-testid="history-when">{`${minuteOf(when, language)} ${dayOf(when, language)}`}</span>
    );
  };
}

/** The sentence of the fields a save changed, none for an act that changed nothing. */
function useChanged() {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  return (changed: PersonLine['changed']) => {
    const fields = (changed ?? [])
      .map((name) => (typeof name === 'string' ? t(FIELD[name]) : name.label[language]))
      .join(', ');
    return fields === '' ? undefined : t('history.changed', { fields });
  };
}

/** A person an act names: the joining word, their small letter and their name, a link to their page
 * where the page holds them. */
function Named({ word, name, to }: { word: string; name: string; to?: string }) {
  return (
    <Group gap="xs" wrap="nowrap">
      <Text {...TYPE.caption}>{word}</Text>
      <PersonAvatar name={name} letters={avatarLetters(name)} place="row" />
      {to === undefined ? (
        <Text {...TYPE.bodyStrong}>{name}</Text>
      ) : (
        <Anchor component={Link} to={to} {...TYPE.bodyStrong}>
          {name}
        </Anchor>
      )}
    </Group>
  );
}

/** One row of the history, whichever side it came from: the act, who did it (an act done to the
 * person) or whom it was on (an act the person did on another), the time. */
type Row = {
  id: string;
  at: string;
  action: OwnAction;
  changed?: PersonLine['changed'];
  by?: string;
  target?: string;
};

function useRows() {
  const { t } = useTranslation();
  const changedOf = useChanged();
  const stamp = useStamp();
  return (rows: Row[], nameOf: (id: string) => string | null): ActLine[] =>
    rows.map((row) => {
      const name = row.target === undefined ? null : nameOf(row.target);
      return {
        id: row.id,
        kind: KIND[row.action],
        title: t(OWN[row.action]),
        changed: changedOf(row.changed),
        at: stamp(row.at),
        object:
          row.by !== undefined ? (
            <Named word={t('history.byWho')} name={row.by} />
          ) : name !== null ? (
            <Named word={t('history.for')} name={name} to={`/staff/${row.target}`} />
          ) : undefined,
      };
    });
}

function Lines({ lines, nameOf }: { lines: PersonLine[]; nameOf: (id: string) => string | null }) {
  const rowsOf = useRows();
  return <ActList acts={rowsOf(lines, nameOf)} />;
}

/** What the person did: the act, the other person's name as a link to their page where the staff
 * copy holds it, and when. */
function OwnLines({ lines, nameOf }: { lines: OwnLine[]; nameOf: (id: string) => string | null }) {
  const rowsOf = useRows();
  return <ActList acts={rowsOf(lines, nameOf)} />;
}

/** One side of the history, read when it is first shown: the last page, newest first, and "more" for
 * the page after it. A failed read says so and offers the press again. */
function OpenSide<Line extends { id: string }>({
  loadKey,
  page,
  read,
  empty,
  draw,
}: {
  loadKey: string[];
  page: PageProps;
  read: (...after: [] | [string]) => Promise<More<Line>>;
  empty: string;
  draw: (lines: Line[]) => ReactNode;
}) {
  const { t } = useTranslation();
  const first = useLoad(loadKey, () => read(), page);
  const [more, setMore] = useState<More<Line> | null>(null);
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);

  if (first.status === 'failed') {
    return (
      <Stack gap="sm" align="flex-start">
        <FormMessage kind="error">{t('history.failed')}</FormMessage>
        <ActionButton meaning="other" onClick={first.reload}>
          {t('history.open')}
        </ActionButton>
      </Stack>
    );
  }
  if (first.data === null) {
    return (
      <ActionButton meaning="other" busy>
        {t('history.open')}
      </ActionButton>
    );
  }
  const lines = [...first.data.lines, ...(more?.lines ?? [])];
  const next = more ? more.next : first.data.next;

  async function ask(after: string) {
    setAsking(true);
    setFailed(false);
    try {
      const reply = await read(after);
      setMore({ lines: [...(more?.lines ?? []), ...reply.lines], next: reply.next });
    } catch (error) {
      refusal(error, page);
      setFailed(true);
    }
    setAsking(false);
  }

  return (
    <Stack gap="md" align="flex-start" w="100%">
      {lines.length === 0 ? <Text c="dimmed">{empty}</Text> : draw(lines)}
      {failed && <FormMessage kind="error">{t('history.failed')}</FormMessage>}
      {next !== null && (
        <ActionButton meaning="other" busy={asking} onClick={() => void ask(next)}>
          {t('history.more')}
        </ActionButton>
      )}
    </Stack>
  );
}

/**
 * A person's history, the two sides of it under a switch: what was done to them, which it opens on,
 * and what they did. A side is read when it is first shown and keeps what it read while the switch
 * goes back and forth. The names of the people an act was on come from `nameOf`, from the staff copy
 * the page already holds; one it lacks shows the act alone.
 */
export function HistoryView({
  page,
  id,
  version,
  nameOf,
  editing,
}: {
  page: PageProps;
  id: string;
  /** The version the person is at: a save reads the history again. */
  version: string;
  nameOf: (id: string) => string | null;
  /** While the record is edited, the section is open on a phone. */
  editing?: boolean;
}) {
  const { t } = useTranslation();
  const [side, setSide] = useState<Side>('to');
  const [shown, setShown] = useState<Side[]>(['to']);
  const show = (next: string) => {
    setSide(next as Side);
    setShown((was) => [...new Set([...was, next as Side])]);
  };
  return (
    <SectionCard
      record
      collapsible
      open={editing}
      icon={<IconHistory size={14} />}
      title={t('history.title')}
    >
      <SideSwitch
        label={t('history.title')}
        value={side}
        sides={[
          { value: 'to', label: t('history.side.to') },
          { value: 'by', label: t('history.side.by') },
        ]}
        onChange={show}
      />
      <div hidden={side !== 'to'}>
        <OpenSide
          loadKey={['person-history', id, version]}
          page={page}
          read={(...after) => page.api.personHistory(id, ...after)}
          empty={t('history.empty')}
          draw={(lines) => <Lines lines={lines} nameOf={nameOf} />}
        />
      </div>
      {shown.includes('by') && (
        <div hidden={side !== 'by'}>
          <OpenSide
            loadKey={['person-history-by', id, version]}
            page={page}
            read={(...after) => page.api.personHistoryBy(id, ...after)}
            empty={t('history.emptyBy')}
            draw={(lines) => <OwnLines lines={lines} nameOf={nameOf} />}
          />
        </div>
      )}
    </SectionCard>
  );
}
