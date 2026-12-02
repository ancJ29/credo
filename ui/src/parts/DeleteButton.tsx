import { IconTrash } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { Dialog } from '../components/organisms/Dialog';
import { ICON_SIZES } from '../design-system/tokens';
import { usePhone } from '../usePhone';

/** Every delete of Settings: the danger-drawn "Xóa" of one unit, field or option, named for what it deletes. On a PC it deletes at once (the save bar's undo brings the change back); on a phone it first asks, in a confirm sheet that says what will happen. */
export function DeleteButton({
  name,
  label,
  word,
  disabled,
  refused,
  onDelete,
}: {
  /** What it deletes, for the sheet's title and its lines. */
  name: string;
  /** The button's spoken name. */
  label: string;
  /** The button's words; "Xóa" when none is given. */
  word?: string;
  disabled?: boolean;
  /** The delete will be refused: a press goes straight to `onDelete`, which says so, and no sheet asks to confirm what cannot happen. */
  refused?: boolean;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const phone = usePhone();
  const words = word ?? t('setup.remove');
  const [asking, setAsking] = useState(false);
  return (
    <>
      <ActionButton
        meaning="danger"
        label={label}
        disabled={disabled}
        onClick={phone && !refused ? () => setAsking(true) : onDelete}
      >
        {words}
      </ActionButton>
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
            lines: [t('setup.deleteGone', { name }), t('setup.deleteSaves')],
          }}
        />
      )}
    </>
  );
}
