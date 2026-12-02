import { type Language, type PasskeyItem, type SessionReply } from '@credo/shared';
import { Group, Stack, Table, Text } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../../api';
import { IconPlus } from '@tabler/icons-react';
import { ICON_SIZES } from '../../design-system/tokens';
import { IconAction } from '../../components/atoms/IconAction';
import { PageState } from '../../components/organisms/PageState';
import { ActionButton } from '../../components/atoms/ActionButton';
import { ActionRow } from '../../components/atoms/ActionRow';
import { Tag } from '../../components/atoms/Tag';
import { FormMessage } from '../../components/molecules/FormMessage';
import { TableScroll } from '../../components/atoms/TableScroll';
import { OwnHead } from './OwnHead';
import { Panel } from '../../components/organisms/Panel';
import { dayOf } from '../../day';
import { Loaded } from '../../frame/Loaded';
import { type PageProps, refusal, useLoad } from '../../page';
import { RenamePasskeyDialog } from '../../parts/RenamePasskeyDialog';

type Props = PageProps & {
  /** The session that replaces the one held: a removal signs the person's other devices out. */
  onSession: (session: SessionReply) => void;
};

/** The list read, or null where the company has passkeys switched off (a 404). */
type Read = PasskeyItem[] | null;

/** One's own passkeys, for anyone signed in: each one's name (the day it was added where it has
 * none), the tag on the one this session was signed in with, day added and day last used, a Rename
 * in a dialog and a Remove that asks first. A removal ends the person's other sessions and answers the one this
 * device keeps. With none held the page says so and leads to the add; where the company has
 * passkeys switched off it says that, with no list. */
export function OwnPasskeysPage(props: Props) {
  const { api, onSession } = props;
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const loaded = useLoad<Read>(
    ['own-passkeys'],
    async () => {
      try {
        return await api.ownPasskeys();
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
    props,
  );
  const [left, setLeft] = useState<PasskeyItem[] | null>(null);
  const [renaming, setRenaming] = useState<PasskeyItem | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<'removed' | 'failed' | null>(null);
  const [busy, setBusy] = useState(false);
  const list = left ?? loaded.data ?? [];
  /** The add is offered once the list is read, where the company has passkeys on. */
  const add = loaded.status === 'ready' && loaded.data !== null;

  async function remove(id: string) {
    setBusy(true);
    setOutcome(null);
    try {
      const done = await api.ownPasskeyRemove(id);
      setLeft(done.passkeys);
      setAsking(null);
      setOutcome('removed');
      onSession(done.session);
    } catch (error) {
      refusal(error, props);
      setAsking(null);
      setOutcome('failed');
    }
    setBusy(false);
  }

  /** The name a passkey reads by: its own, else the day it was added. */
  const nameOf = (passkey: PasskeyItem) =>
    passkey.name ?? t('passkey.keyOf', { day: dayOf(passkey.addedAt, language) });

  async function rename(passkey: PasskeyItem, name: string) {
    try {
      setLeft(await api.ownPasskeyRename(passkey.id, name));
    } catch (error) {
      refusal(error, props);
      throw error;
    }
  }

  return (
    <Stack gap="lg" maw={720}>
      <OwnHead
        title={t('ownPasskeys.title')}
        phoneAct={
          add && (
            <IconAction
              accent
              to="/passkey"
              label={t('ownPasskey.submit')}
              icon={<IconPlus size={ICON_SIZES.bar} aria-hidden />}
            />
          )
        }
        act={
          add && (
            <ActionButton meaning={list.length === 0 ? 'main' : 'other'} to="/passkey">
              {t('ownPasskey.submit')}
            </ActionButton>
          )
        }
      />
      <Loaded status={loaded.status} onRetry={loaded.reload}>
        {loaded.data === null ? (
          <FormMessage kind="warning">{t('ownPasskey.off')}</FormMessage>
        ) : (
          <>
            <Text c="dimmed">{t('ownPasskeys.text')}</Text>
            {outcome === 'removed' && (
              <FormMessage kind="success">{t('ownPasskeys.removed')}</FormMessage>
            )}
            {outcome === 'failed' && (
              <FormMessage kind="error">{t('passkey.removeFailed')}</FormMessage>
            )}
            {list.length === 0 ? (
              <PageState state="empty">{t('ownPasskeys.none')}</PageState>
            ) : (
              <TableScroll>
                <Table>
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>{t('passkey.colKey')}</Table.Th>
                      <Table.Th>{t('passkey.colAdded')}</Table.Th>
                      <Table.Th>{t('passkey.colLastUsed')}</Table.Th>
                      <Table.Th />
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {list.map((passkey) => {
                      const name = nameOf(passkey);
                      return (
                        <Table.Tr key={passkey.id}>
                          <Table.Td>
                            <Group gap="xs">
                              {name}
                              {passkey.current && <Tag>{t('passkey.inUse')}</Tag>}
                            </Group>
                          </Table.Td>
                          <Table.Td>{dayOf(passkey.addedAt, language)}</Table.Td>
                          <Table.Td>
                            {passkey.lastUsedAt === null
                              ? t('passkey.never')
                              : dayOf(passkey.lastUsedAt, language)}
                          </Table.Td>
                          <Table.Td ta="right">
                            <Group gap="xs" justify="flex-end" wrap="nowrap">
                              <ActionButton
                                meaning="other"
                                disabled={busy}
                                label={`${t('passkey.rename')}: ${name}`}
                                onClick={() => setRenaming(passkey)}
                              >
                                {t('passkey.rename')}
                              </ActionButton>
                              <ActionButton
                                meaning="other"
                                disabled={busy}
                                label={`${t('ownPasskeys.remove')}: ${name}`}
                                onClick={() => setAsking(passkey.id)}
                              >
                                {t('ownPasskeys.remove')}
                              </ActionButton>
                            </Group>
                          </Table.Td>
                        </Table.Tr>
                      );
                    })}
                  </Table.Tbody>
                </Table>
              </TableScroll>
            )}
            {asking !== null && (
              <Panel>
                <Stack gap="sm">
                  <Text>{t('ownPasskeys.removeAsk')}</Text>
                  <ActionRow>
                    <ActionButton meaning="main" busy={busy} onClick={() => void remove(asking)}>
                      {t('ownPasskeys.removeConfirm')}
                    </ActionButton>
                    <ActionButton meaning="other" onClick={() => setAsking(null)}>
                      {t('ownPasskeys.removeCancel')}
                    </ActionButton>
                  </ActionRow>
                </Stack>
              </Panel>
            )}
            {renaming !== null && (
              <RenamePasskeyDialog
                name={renaming.name}
                subject={nameOf(renaming)}
                save={(name) => rename(renaming, name)}
                onClose={() => setRenaming(null)}
              />
            )}
          </>
        )}
      </Loaded>
    </Stack>
  );
}
