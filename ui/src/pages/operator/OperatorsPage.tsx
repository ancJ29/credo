import type { Language, OperatorItem } from '@credo/shared';
import { columnsKey } from '../../columnsKey';
import { IconFingerprint, IconLink, IconTrash } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import type { Api } from '../../api';
import { ActionButton } from '../../components/atoms/ActionButton';
import { Tag } from '../../components/atoms/Tag';
import { RecordList, type RecordItem } from '../../components/organisms/RecordList';
import { ICON_SIZES } from '../../design-system/tokens';
import { dayOf } from '../../day';
import { useLoad } from '../../page';
import { ListTitleRow } from '../../parts/ListTitleRow';
import { PageShell } from '../../parts/PageShell';
import { usePhone } from '../../usePhone';

type Props = { api: Api; onSignedOut: () => void };

/** Everyone who may sign in to the console, the one added last first, on `RecordList`: their name (the reader's tagged "you"), who added them and when (the day alone once that operator is deleted), a tag only on one who is invited (a working one has none), how many passkeys they hold and when they last signed in. An invited one offers a new link as the row’s quick act, and an active one (not the reader) the same in the menu for a lost passkey, above the delete; each one but the reader's has a delete, in the menu, each its own page; the reader's menu leads to their own passkeys. No secret is shown. */
export function OperatorsPage({ api, onSignedOut }: Props) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const navigate = useNavigate();
  const onPhone = usePhone();
  const loaded = useLoad(['operators'], () => api.listOperators(), { onSignedOut });
  const operators = loaded.data ?? [];

  const itemOf = (one: OperatorItem): RecordItem => {
    const by = one.addedBy ?? (one.addedByTerminal ? t('team.terminal') : null);
    const day = dayOf(one.addedAt, language);
    // An adder who is gone is not named: a dash after “added by” reads as a fault.
    const added = by === null ? t('team.addedOn', { day }) : t('team.addedLine', { by, day });
    const signedIn = dayOf(one.signedInAt, language);
    const invitedLink =
      one.state === 'invited' && !one.you
        ? [
            {
              label: t('team.newLink'),
              icon: <IconLink size={ICON_SIZES.button} />,
              onClick: () => void navigate(`/operator/operators/${one.id}/link`),
            },
          ]
        : [];
    return {
      key: one.id,
      title: one.name,
      tags: one.you ? <Tag>{t('team.you')}</Tag> : undefined,
      subtitle: added,
      lines: [added, `${t('team.colPasskeys')}: ${one.passkeys} · ${signedIn}`],
      cells: [String(one.passkeys), signedIn],
      status: one.state === 'invited' ? <Tag meaning="info">{t('team.invited')}</Tag> : undefined,
      quick: invitedLink,
      menu: one.you
        ? [
            {
              label: t('passkey.menu'),
              icon: <IconFingerprint size={ICON_SIZES.field} />,
              onClick: () => void navigate('/operator/passkeys'),
            },
          ]
        : [
            ...(one.state === 'active'
              ? [
                  {
                    label: t('team.replaceLink'),
                    icon: <IconLink size={ICON_SIZES.field} />,
                    onClick: () => void navigate(`/operator/operators/${one.id}/link`),
                  },
                ]
              : []),
            {
              label: t('team.delete'),
              icon: <IconTrash size={ICON_SIZES.field} />,
              onClick: () => void navigate(`/operator/operators/${one.id}/delete`),
              danger: true,
            },
          ],
    };
  };

  return (
    <PageShell
      title={t('nav.operators')}
      head={
        onPhone ? (
          <ListTitleRow
            title={t('nav.operators')}
            add={{ label: t('team.add'), to: '/operator/operators/new' }}
          />
        ) : undefined
      }
      actions={
        <ActionButton meaning="main" to="/operator/operators/new">
          {t('team.add')}
        </ActionButton>
      }
      status={loaded.status}
      onRetry={loaded.reload}
    >
      <RecordList
        storeAs={columnsKey('operators')}
        words={{
          person: t('team.colName'),
          status: t('team.colState'),
          acts: t('staff.colActs'),
          menu: t('person.moreActs'),
          call: '',
        }}
        columns={[
          { id: 'passkeys', heading: t('team.colPasskeys') },
          { id: 'signedIn', heading: t('team.colSignedIn') },
        ]}
        items={operators.map(itemOf)}
      />
    </PageShell>
  );
}
