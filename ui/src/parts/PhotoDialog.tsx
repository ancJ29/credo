import { avatarLetters, type Employee, notNamed, type PhotoReply } from '@credo/shared';
import { FileButton, Stack, Text } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { PhotoPreview } from '../components/molecules/PhotoPreview';
import { Dialog } from '../components/organisms/Dialog';
import { TYPE } from '../design-system/tokens';
import { personLine } from '../staffNames';
import type { PageProps } from '../page';
import { shrinkToPhoto } from '../photo';
import { useSave } from '../useSave';

/** A person’s photo, in a dialog: the photo now, as the large picture it is kept as and the small circle in a list; a chosen picture is cut and made small at once and shown as it will be kept, and “Save photo” saves it over the version held. A newer photo someone else saved is shown, with the words that it is, and a failure or a file that cannot be used is said inside. */
export function PhotoDialog({
  page,
  person,
  held,
  slot,
  onHeld,
  onClose,
}: {
  page: PageProps;
  person: Pick<Employee, 'id' | 'name' | 'code' | 'shortName'>;
  /** The photo as the page holds it, with its version: the page’s, so a save of the details never takes it back. */
  held: PhotoReply;
  /** The colour slot of the person’s department, as the page and the list draw its name: the preview’s letters sit on it; none (null) where the person has no department. */
  slot?: number | null;
  /** The page takes the photo just saved, or the newer one a conflict carried. */
  onHeld: (photo: PhotoReply) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<string | null>(null);
  /** The file chosen cannot be made a photo. */
  const [unusable, setUnusable] = useState(false);
  const { busy, outcome, run, clear } = useSave<PhotoReply>(page);

  async function choose(file: File | null) {
    if (!file) return;
    clear();
    setUnusable(false);
    try {
      setPicked(await shrinkToPhoto(file));
    } catch {
      setUnusable(true);
    }
  }

  async function save() {
    setUnusable(false);
    const done = await run(
      () => page.api.savePhoto(person.id, { photo: picked!, version: held.version }),
      (newer) => {
        // The newer photo is shown and its version held, so the next try is over it.
        if (newer) onHeld(newer);
        setPicked(null);
      },
    );
    if (!done) return;
    onHeld(done.reply);
    onClose();
  }

  return (
    <Dialog
      opened
      onClose={onClose}
      sheet
      title={t('person.photo')}
      subject={personLine(person)}
      problem={
        unusable
          ? t('person.photoUnusable')
          : outcome
            ? t(outcome.kind === 'conflict' ? 'person.photoConflict' : 'person.photoFailed')
            : undefined
      }
      acts={{
        main: {
          label: t('person.photoSave'),
          onClick: () => void save(),
          busy,
          disabled: picked === null,
        },
        others: [{ label: t('parts.cancel'), onClick: onClose }],
      }}
    >
      <Stack align="flex-start">
        <PhotoPreview
          name={person.name}
          letters={avatarLetters(person.name)}
          photo={picked ?? held.photo}
          slot={slot}
          nameless={notNamed(person)}
          chosen={picked !== null}
        />
        <FileButton accept="image/*" onChange={(file) => void choose(file)}>
          {(props) => (
            <ActionButton meaning="other" onClick={props.onClick}>
              {t('person.photoChoose')}
            </ActionButton>
          )}
        </FileButton>
        <Text {...TYPE.caption}>{t('person.photoHint')}</Text>
      </Stack>
    </Dialog>
  );
}
