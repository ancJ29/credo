import { type Language, type PersonAction, type PersonLine } from '@credo/shared';
import { Stack, Text } from '@mantine/core';
import { IconHistory } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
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

/** The lines read after the first page, and the cursor of the page after them. */
type More = { lines: PersonLine[]; next: string | null };

function Lines({ lines }: { lines: PersonLine[] }) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  return (
    <Stack gap="sm">
      {lines.map((line) => {
        const when = Date.parse(line.at);
        const fields = (line.changed ?? [])
          .map((name) => (typeof name === 'string' ? t(FIELD[name]) : name.label[language]))
          .join(', ');
        return (
          <Stack key={line.id} gap={2}>
            <Text {...TYPE.bodyStrong} role="heading" aria-level={4}>
              {t(DID[line.action])}
            </Text>
            {fields !== '' && <Text>{t('history.changed', { fields })}</Text>}
            <Text {...TYPE.caption}>
              {line.by} ·{' '}
              <span data-testid="history-when">{`${dayOf(when, language)} ${timeOf(when, language)}`}</span>
            </Text>
          </Stack>
        );
      })}
    </Stack>
  );
}

/** What was done to the person, read once the card is pressed: the last page, newest first, and
 * "more" for the page after it. A failed read says so and offers the press again. */
function OpenHistory({ page, id, version }: { page: PageProps; id: string; version: string }) {
  const { t } = useTranslation();
  const first = useLoad(['person-history', id, version], () => page.api.personHistory(id), page);
  const [more, setMore] = useState<More | null>(null);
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
      const reply = await page.api.personHistory(id, after);
      setMore({ lines: [...(more?.lines ?? []), ...reply.lines], next: reply.next });
    } catch (error) {
      refusal(error, page);
      setFailed(true);
    }
    setAsking(false);
  }

  return (
    <Stack gap="md" align="flex-start">
      {lines.length === 0 ? <Text c="dimmed">{t('history.empty')}</Text> : <Lines lines={lines} />}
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
 * What was done to a person, newest first, at the foot of their page: a card that stays closed
 * until it is pressed, so the page makes no call for it. It reads through its own load, never the
 * staff copy, and moves whole where the page changes.
 */
export function PersonHistory({
  page,
  id,
  version,
}: {
  page: PageProps;
  id: string;
  /** The version the person is at: a save reads the history again. */
  version: string;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <DetailCard icon={<IconHistory size={14} />} title={t('history.title')}>
      {open ? (
        <OpenHistory key={version} page={page} id={id} version={version} />
      ) : (
        <ActionButton meaning="other" onClick={() => setOpen(true)}>
          {t('history.open')}
        </ActionButton>
      )}
    </DetailCard>
  );
}
