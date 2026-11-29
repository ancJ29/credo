import { avatarLetters, type PhotoReply } from '@credo/shared';
import { FileButton, Group, Stack, Text } from '@mantine/core';
import { PersonAvatar } from '../components/atoms/PersonAvatar';
import { ActionButton } from '../components/atoms/ActionButton';
import { IconPhoto } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DetailCard } from './DetailCards';
import { type PageProps, refusal } from '../page';
import { shrinkToPhoto } from '../photo';
import { FormMessage } from '../components/molecules/FormMessage';

type Outcome = 'saved' | 'failed' | 'unusable' | 'conflict' | null;

type Props = {
  page: PageProps;
  id: string;
  name: string;
  /** The short name, when the company keeps one: the letters come from it. */
  shortName?: string;
  /** The photo as it stands, with its version: the page's, since a save of the details redraws the
   * form and must not take the photo's version back to the one first read. */
  held: PhotoReply;
  /** The page takes the photo just saved, or the newer one a conflict carried. */
  onHeld: (photo: PhotoReply) => void;
  /** Whether this person may change photos. */
  editable: boolean;
};

/** A person's photo: shown, and for whoever may change a person, chosen from a file. The picture
 * is made small in the browser; a save sends the version it was read at. */
export function PhotoPanel({ page, id, name, shortName, held, onHeld, editable }: Props) {
  const { t } = useTranslation();
  const [outcome, setOutcome] = useState<Outcome>(null);

  async function choose(file: File | null) {
    if (!file) return;
    setOutcome(null);
    let photo: string;
    try {
      photo = await shrinkToPhoto(file);
    } catch {
      return setOutcome('unusable');
    }
    try {
      const result = await page.api.savePhoto(id, { photo, version: held.version });
      if (result.kind === 'conflict') {
        // The newer photo is shown and its version held, so the next try is over it.
        if (result.current) onHeld(result.current);
        return setOutcome('conflict');
      }
      onHeld(result.reply);
      setOutcome('saved');
    } catch (error) {
      refusal(error, page);
      setOutcome('failed');
    }
  }

  return (
    <DetailCard icon={<IconPhoto size={14} />} title={t('person.photo')}>
      <Group>
        <PersonAvatar
          name={name}
          letters={avatarLetters(name, shortName)}
          photo={held.photo}
          place="page"
        />
        {!held.photo && <Text c="dimmed">{t('person.photoNone')}</Text>}
      </Group>
      {outcome === 'saved' && <FormMessage kind="saved">{t('person.photoSaved')}</FormMessage>}
      {outcome !== null && outcome !== 'saved' && (
        <FormMessage kind="error">
          {t(
            outcome === 'failed'
              ? 'person.photoFailed'
              : outcome === 'unusable'
                ? 'person.photoUnusable'
                : 'person.photoConflict',
          )}
        </FormMessage>
      )}
      {editable && (
        <Stack gap={4} align="flex-start">
          <FileButton accept="image/*" onChange={(file) => void choose(file)}>
            {(props) => (
              <ActionButton meaning="other" onClick={props.onClick}>
                {t('person.photoChoose')}
              </ActionButton>
            )}
          </FileButton>
          <Text size="xs" c="dimmed">
            {t('person.photoHint')}
          </Text>
        </Stack>
      )}
    </DetailCard>
  );
}
