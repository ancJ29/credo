import type { Language, OperatorItem } from '@credo/shared';
import { Placeholder } from '../../components/atoms/Placeholder';
import { useState } from 'react';
import { IconFingerprint, IconLink, IconTrash } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { ActionButton } from '../../components/atoms/ActionButton';
import { Tag } from '../../components/atoms/Tag';
import { RecordList, type RecordItem } from '../../components/organisms/RecordList';
import { ICON_SIZES } from '../../design-system/tokens';
import { dayOf } from '../../day';
import { useLoad, type OperatorPageProps } from '../../page';
import { ListTitleRow } from '../../components/organisms/ListTitleRow';
import { PageShell } from '../../parts/PageShell';
import type { Passkeys } from '../../passkeys';
import { DeleteOperatorDialog } from '../../parts/DeleteOperatorDialog';
import { OperatorLinkDialog } from '../../parts/OperatorLinkDialog';
import { usePhone } from '../../usePhone';

/** A part of a grey line kept on one line, so the line breaks between its parts; a part too long for a phone's row (a long name) still wraps. */
const whole = (part: string) => (part.length > PART_MAX ? part : part.replaceAll(' ', '\u00a0'));
const PART_MAX = 32;

/** The colleague an act is asked of, and which: a new link or the delete. */
type Acting = { kind: 'link' | 'delete'; one: OperatorItem } | null;

/** Everyone who may sign in to the console, the one added last first, on `RecordList`: their name (the reader's tagged "you"), who added them and when (the day alone once that operator is deleted), a tag only on one who is invited (a working one has none), and how many passkeys they hold and when they last signed in (from 1200 in two columns, below it after the added line in the row's own second line, which breaks between its parts and leaves out a sign-in that never was). An invited one offers a new link as the row’s quick act, and an active one (not the reader) the same in the menu for a lost passkey, above the delete; each one but the reader's has a delete, in the menu; a new link and the delete are each asked in a confirm over the list (a sheet on a phone) with the passkey's touch inside it; the reader's menu leads to their own passkeys. No secret is shown. */
export function OperatorsPage({
  api,
  passkeys,
  onSignedOut,
  columnWidths,
}: OperatorPageProps & { passkeys: Passkeys }) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const navigate = useNavigate();
  const onPhone = usePhone();
  const columns = columnWidths?.('operators');
  const loaded = useLoad(['operators'], () => api.listOperators(), { onSignedOut });
  const operators = loaded.data ?? [];
  const [acting, setActing] = useState<Acting>(null);

  const itemOf = (one: OperatorItem): RecordItem => {
    const by = one.addedBy ?? null;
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
              onClick: () => setActing({ kind: 'link', one }),
            },
          ]
        : [];
    return {
      key: one.id,
      title: one.name,
      tags: one.you ? <Tag>{t('team.you')}</Tag> : undefined,
      subtitle: added,
      line: [
        ...added.split(' · '),
        `${t('team.colPasskeys')}: ${one.passkeys}`,
        // Someone never seen has no last sign-in to say.
        ...(one.signedInAt === null ? [] : [`${t('team.colSignedIn')}: ${signedIn}`]),
      ]
        .map(whole)
        .join('\u00a0· '),
      cells: [
        String(one.passkeys),
        one.signedInAt === null ? (
          <Placeholder key="signedIn" inline>
            {t('team.notSignedIn')}
          </Placeholder>
        ) : (
          signedIn
        ),
      ],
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
                    onClick: () => setActing({ kind: 'link', one }),
                  },
                ]
              : []),
            {
              label: t('team.delete'),
              icon: <IconTrash size={ICON_SIZES.field} />,
              onClick: () => setActing({ kind: 'delete', one }),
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
            add={{
              label: t('team.add'),
              short: t('common.addShort'),
              to: '/operator/operators/new',
            }}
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
        widths={columns?.widths}
        onWidths={columns?.keep}
        words={{
          name: t('team.colName'),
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
      {acting?.kind === 'link' && (
        <OperatorLinkDialog
          api={api}
          passkeys={passkeys}
          colleague={acting.one}
          onClose={() => setActing(null)}
          onGone={() => {
            setActing(null);
            loaded.reload();
          }}
          onSignedOut={onSignedOut}
        />
      )}
      {acting?.kind === 'delete' && (
        <DeleteOperatorDialog
          api={api}
          passkeys={passkeys}
          colleague={acting.one}
          onClose={() => setActing(null)}
          onDone={() => {
            setActing(null);
            loaded.reload();
          }}
          onSignedOut={onSignedOut}
        />
      )}
    </PageShell>
  );
}
