import type { Language, PasskeyItem } from '@credo/shared';
import { IconPencil, IconTrash } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Placeholder } from '../components/atoms/Placeholder';
import { Tag } from '../components/atoms/Tag';
import { RecordList, type RecordItem } from '../components/organisms/RecordList';
import { dayOf } from '../day';
import { ICON_SIZES } from '../design-system/tokens';
import { passkeyName } from '../passkeys';
import { RemovePasskeyDialog } from './RemovePasskeyDialog';
import { RenamePasskeyDialog } from './RenamePasskeyDialog';

/** A person's or an operator's passkeys as one list on `RecordList`: each by its name (the one in use tagged), the day added and the day last used (a table's two columns; a row and a phone’s row say the last use under the name, where there is no column), and a menu of Rename (in a dialog) and Remove (asked in a bottom sheet on a phone, a dialog above it). The page does the saving and the removing, the touch included: `onRename` rejects where it could not keep the name, `onRemove` answers once it has tried and says by itself how it went. `removal` is the area's own words for the question. */
export function PasskeyList({
  passkeys,
  busy,
  onRename,
  onRemove,
  removal,
  opened,
  widths,
  onWidths,
}: {
  passkeys: PasskeyItem[];
  busy: boolean;
  onRename: (passkey: PasskeyItem, name: string) => Promise<void>;
  onRemove: (passkey: PasskeyItem) => Promise<void>;
  removal: { confirm: string; lines: string[] };
  /** A dialog the list draws already open, for a sample of it: the key's id and which dialog. */
  opened?: { id: string; dialog: 'remove' | 'rename' };
  /** The table's column widths this device kept and how to keep them; none leaves the columns unresizable. */
  widths?: () => Record<string, number>;
  onWidths?: (widths: Record<string, number>) => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  /** The passkey whose removal the dialog asks about, and the one whose name the other changes. */
  const named = (dialog: 'remove' | 'rename') =>
    passkeys.find(({ id }) => opened?.dialog === dialog && opened.id === id);
  const [asking, setAsking] = useState<PasskeyItem | undefined>(() => named('remove'));
  const [renaming, setRenaming] = useState<PasskeyItem | undefined>(() => named('rename'));
  const nameOf = (passkey: PasskeyItem) => passkeyName(passkey, t('passkey.keyOf'));

  const itemOf = (passkey: PasskeyItem): RecordItem => {
    const used =
      passkey.lastUsedAt === null
        ? t('passkey.never')
        : t('passkey.usedLine', { day: dayOf(passkey.lastUsedAt, language) });
    return {
      key: passkey.id,
      title: nameOf(passkey),
      tags: passkey.current ? <Tag>{t('passkey.inUse')}</Tag> : undefined,
      subtitle: '',
      line: used,
      cells: [
        dayOf(passkey.addedAt, language),
        passkey.lastUsedAt === null ? (
          <Placeholder key="never" inline>
            {t('passkey.never')}
          </Placeholder>
        ) : (
          dayOf(passkey.lastUsedAt, language)
        ),
      ],
      quick: [],
      menu: [
        {
          label: t('passkey.rename'),
          icon: <IconPencil size={ICON_SIZES.field} />,
          onClick: () => setRenaming(passkey),
        },
        {
          label: t('passkey.remove'),
          icon: <IconTrash size={ICON_SIZES.field} />,
          onClick: () => setAsking(passkey),
          danger: true,
        },
      ],
    };
  };

  return (
    <>
      <RecordList
        widths={widths}
        onWidths={onWidths}
        words={{
          name: t('passkey.colKey'),
          status: '',
          acts: t('staff.colActs'),
          menu: t('person.moreActs'),
          call: '',
        }}
        columns={[
          { id: 'added', heading: t('passkey.colAdded') },
          { id: 'lastUsed', heading: t('passkey.colLastUsed') },
        ]}
        items={passkeys.map(itemOf)}
      />
      {asking && (
        <RemovePasskeyDialog
          name={asking.name}
          day={dayOf(asking.addedAt, language)}
          confirm={removal.confirm}
          lines={removal.lines}
          busy={busy}
          onConfirm={() =>
            void (async () => {
              await onRemove(asking);
              setAsking(undefined);
            })()
          }
          onClose={() => setAsking(undefined)}
        />
      )}
      {renaming && (
        <RenamePasskeyDialog
          name={renaming.name}
          subject={nameOf(renaming)}
          save={(name) => onRename(renaming, name)}
          onClose={() => setRenaming(undefined)}
        />
      )}
    </>
  );
}
