import { IconTrash } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { IconAction } from '../components/atoms/IconAction';
import { Dialog } from '../components/organisms/Dialog';
import { ICON_SIZES } from '../design-system/tokens';
import { usePhone } from '../usePhone';

/** Every delete of Settings: the "Xóa" of one unit, field or option, named for what it deletes, in red words with no fill where it deletes what is saved and plain where it removes an option or a row not saved yet. On a PC it deletes at once (the save bar's undo brings the change back); on a phone it first asks, in a confirm sheet that says what will happen, but for a row never saved, which goes at once at every width. */
export function DeleteButton({
  name,
  label,
  word,
  disabled,
  plain,
  unsaved,
  icon,
  onDelete,
}: {
  /** Drawn as the bin alone, at the end of the row it deletes. */
  icon?: boolean;
  /** What it deletes, for the sheet's title and its lines. */
  name: string;
  /** The button's spoken name. */
  label: string;
  /** The button's words; "Xóa" when none is given. */
  word?: string;
  disabled?: boolean;
  /** What goes is an option or a row not saved yet: a plain button, not the danger's red. */
  plain?: boolean;
  /** What goes was never saved, so nothing is lost: no question. */
  unsaved?: boolean;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const phone = usePhone();
  const words = word ?? t('setup.remove');
  const [asking, setAsking] = useState(false);
  const press = phone && !unsaved ? () => setAsking(true) : onDelete;
  return (
    <>
      {icon ? (
        <IconAction
          label={label}
          icon={<IconTrash size={ICON_SIZES.button} aria-hidden />}
          disabled={disabled}
          onClick={press}
        />
      ) : (
        <ActionButton
          meaning={plain ? 'other' : 'quietDanger'}
          label={label}
          disabled={disabled}
          onClick={press}
        >
          {words}
        </ActionButton>
      )}
      {asking && (
        <Dialog
          opened
          sheet
          onClose={() => setAsking(false)}
          title={t('setup.deleteTitle', { name })}
          acts={{
            main: {
              label: words,
              onClick: () => {
                setAsking(false);
                onDelete();
              },
            },
            others: [{ label: t('parts.cancel'), onClick: () => setAsking(false) }],
            danger: true,
          }}
          confirm={{
            tone: 'danger',
            icon: <IconTrash size={ICON_SIZES.mark} />,
            lines: [t('setup.deleteSaves')],
          }}
        />
      )}
    </>
  );
}
