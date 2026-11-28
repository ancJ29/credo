import {
  type Language,
  type OwnAction,
  type OwnLine,
  type PersonAction,
  type PersonLine,
} from '@credo/shared';
import { Anchor, Stack, Text } from '@mantine/core';
import { IconHistory } from '@tabler/icons-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ActionButton } from '../components/atoms/ActionButton';
import { SideSwitch } from '../components/atoms/SideSwitch';
import { FormMessage } from '../components/molecules/FormMessage';
import { TYPE } from '../design-system/tokens';
import { dayOf, timeOf } from '../day';
import { type PageProps, refusal, useLoad } from '../page';
import { DetailCard } from './DetailCards';

/** What each act reads as, in the dictionary. */
const DID = {
  'employee.create': 'history.did.create',
  'employee.import': 'history.did.import',
  'employee.save': 'history.did.save',
  'employee.archive': 'history.did.archive',
  'employee.restore': 'history.did.restore',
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

/** The time of a line, drawn by the day's own words. */
function When({ at }: { at: string }) {
  const { i18n } = useTranslation();
  const language = i18n.language as Language;
  const when = Date.parse(at);
  return (
    <span data-testid="history-when">{`${dayOf(when, language)} ${timeOf(when, language)}`}</span>
  );
}

/** One act: its words, the fields a save changed, and what the side adds under them. */
function Act({
  title,
  changed,
  children,
}: {
  title: string;
  changed: PersonLine['changed'];
  children: ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const fields = (changed ?? [])
    .map((name) => (typeof name === 'string' ? t(FIELD[name]) : name.label[language]))
    .join(', ');
  return (
    <Stack gap={2}>
      <Text {...TYPE.bodyStrong} role="heading" aria-level={4}>
        {title}
      </Text>
      {fields !== '' && <Text>{t('history.changed', { fields })}</Text>}
      {children}
    </Stack>
  );
}

function Lines({ lines }: { lines: PersonLine[] }) {
  const { t } = useTranslation();
  return (
    <Stack gap="sm">
      {lines.map((line) => (
        <Act key={line.id} title={t(DID[line.action])} changed={line.changed}>
          <Text {...TYPE.caption}>
            {line.by} · <When at={line.at} />
          </Text>
        </Act>
      ))}
    </Stack>
  );
}

/** What the person did: the act, the other person's name as a link to their page where the staff
 * copy holds it, and when. */
function OwnLines({
  lines,
  nameOf,
}: {
  lines: OwnLine[];
  nameOf: (id: string) => string | null;
}) {
  const { t } = useTranslation();
  return (
    <Stack gap="sm">
      {lines.map((line) => {
        const name = line.target === undefined ? null : nameOf(line.target);
        return (
          <Act key={line.id} title={t(OWN[line.action])} changed={line.changed}>
            {name !== null && (
              <Anchor component={Link} to={`/staff/${line.target}`}>
                {name}
              </Anchor>
            )}
            <Text {...TYPE.caption}>
              <When at={line.at} />
            </Text>
          </Act>
        );
      })}
    </Stack>
  );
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
    <Stack gap="md" align="flex-start">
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
}: {
  page: PageProps;
  id: string;
  /** The version the person is at: a save reads the history again. */
  version: string;
  nameOf: (id: string) => string | null;
}) {
  const { t } = useTranslation();
  const [side, setSide] = useState<Side>('to');
  const [shown, setShown] = useState<Side[]>(['to']);
  const show = (next: string) => {
    setSide(next as Side);
    setShown((was) => [...new Set([...was, next as Side])]);
  };
  return (
    <Stack gap="md">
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
          draw={(lines) => <Lines lines={lines} />}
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
    </Stack>
  );
}

/**
 * What was done to a person, and what they did, at the foot of their page: a card that stays closed
 * until it is pressed, so the page makes no call for it. It reads through its own load, never the
 * staff copy, and moves whole where the page changes.
 */
export function PersonHistory({
  page,
  id,
  version,
  nameOf,
}: {
  page: PageProps;
  id: string;
  /** The version the person is at: a save reads the history again. */
  version: string;
  nameOf: (id: string) => string | null;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <DetailCard icon={<IconHistory size={14} />} title={t('history.title')}>
      {open ? (
        <HistoryView key={version} page={page} id={id} version={version} nameOf={nameOf} />
      ) : (
        <ActionButton meaning="other" onClick={() => setOpen(true)}>
          {t('history.open')}
        </ActionButton>
      )}
    </DetailCard>
  );
}
