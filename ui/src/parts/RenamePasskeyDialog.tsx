import { PASSKEY_NAME_MAX, passkeyNameSchema } from '@credo/shared';
import { Stack, TextInput } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog } from '../components/organisms/Dialog';

/** A passkey's name, in a dialog its owner opens from the row: one box holding the name it has now (empty where it has none), at most 40 characters, an empty one refused at the field. The page does the saving through `save`, which rejects when it could not; the dialog then says so inside itself and stays open, and closes once the name is kept. */
export function RenamePasskeyDialog({
  name,
  subject,
  save,
  onClose,
}: {
  /** The name the passkey has now, or none. */
  name: string | null;
  /** What the dialog says it renames, the key as the list reads it. */
  subject: string;
  /** Keeps the name, rejecting where it could not be kept. */
  save: (name: string) => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [typed, setTyped] = useState(name ?? '');
  const [field, setField] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setField(null);
    setProblem(null);
    if (!passkeyNameSchema.safeParse(typed).success) return setField(t('passkey.renameEmpty'));
    setBusy(true);
    try {
      await save(typed);
      onClose();
    } catch {
      setProblem(t('passkey.renameFailed'));
      setBusy(false);
    }
  }

  return (
    <Dialog
      opened
      onClose={onClose}
      title={t('passkey.renameTitle')}
      subject={subject}
      problem={problem ?? undefined}
      acts={{
        main: { label: t('parts.save'), onClick: () => void submit(), busy },
        others: [{ label: t('parts.cancel'), onClick: onClose }],
      }}
    >
      <Stack>
        <TextInput
          label={t('passkey.renameLabel')}
          description={t('passkey.renameHint')}
          autoComplete="off"
          maxLength={PASSKEY_NAME_MAX}
          error={field ?? undefined}
          value={typed}
          onChange={(event) => setTyped(event.currentTarget.value)}
        />
      </Stack>
    </Dialog>
  );
}
