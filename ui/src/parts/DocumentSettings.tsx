import {
  type DocumentSetupDoc,
  dayCode,
  type DocumentSetupKind,
  type SaveDocumentSetupRequest,
} from '@credo/shared';
import { Stack } from '@mantine/core';
import { type ComponentProps, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumberingFields, numberingTyped } from '../components/molecules/NumberingFields';
import { PageHeader } from '../components/organisms/PageHeader';
import { SaveMessage } from '../components/organisms/SaveMessage';
import { SettingsSection } from '../components/molecules/SettingsSection';
import { CopyFailed } from './CopyAge';
import { useSavePart } from './OneSaveBar';
import classes from './settings.module.css';

/** What a save of a code format came to, or that the numbering typed is not one the BFF would take. */
export type DocumentOutcome =
  'saved' | 'failed' | 'refused' | 'conflict' | 'invalidNumbering' | null;

/** The page's own title and way back. */
type Head = Pick<ComponentProps<typeof PageHeader>, 'title' | 'back' | 'tag'>;

/**
 * The one settings page of how a code is made, for orders and for delivery requests alike: the prefix and the
 * digits of the day's number, with the example line of the first code of today. The date is always in the code
 * and the number starts again at 1 each day, as its line says. It keeps what was typed until a save is taken;
 * the caller reads the setup, sends the save and says what came of it, and the form is drawn anew (a new `key`)
 * over the setup a save or a reload brings.
 */
export function DocumentSettings({
  kind,
  head,
  setup,
  today,
  otherName,
  stale = false,
  saving,
  outcome,
  taken,
  onSave,
  onRefused,
  onReload,
}: {
  kind: DocumentSetupKind;
  head: Head;
  setup: DocumentSetupDoc['setup'];
  /** Today's day, `YYYY-MM-DD`, for the example line. */
  today: string;
  /** The other kind's name, said where a prefix is refused for being its own. */
  otherName: string;
  /** The page's last re-read failed: the setup drawn is the one held before it. */
  stale?: boolean;
  saving: boolean;
  outcome: DocumentOutcome;
  /** The last save was refused for a prefix the other kind has. */
  taken: boolean;
  onSave: (setup: SaveDocumentSetupRequest['setup']) => void | Promise<void>;
  /** The numbering is not one the BFF would take: nothing is sent. */
  onRefused: (outcome: 'invalidNumbering') => void;
  onReload: () => void;
}) {
  const { t } = useTranslation();
  const [first] = useState(() => ({
    prefix: setup.numbering.prefix,
    digits: String(setup.numbering.digits),
  }));
  const [typed, setTyped] = useState(first);
  /** The prefix the last save sent, which a refusal for being the other's belongs to. */
  const [sent, setSent] = useState<string | null>(null);
  const title = t(`documents.${kind}Title`);
  /** Raised at each refused press, so that the second is answered as the first. */
  const [refusals, setRefusals] = useState(0);
  const refused = outcome === 'invalidNumbering' ? refusals + 1 : 0;
  const changed = typed.prefix !== first.prefix || typed.digits !== first.digits;
  /** The fold's grey line, the first code of today; none while what is typed makes no code. */
  const made = numberingTyped(typed);

  const submit = useSavePart({
    changed,
    busy: saving,
    save: () => {
      const numbering = numberingTyped(typed);
      if (!numbering.success) {
        setRefusals((times) => times + 1);
        return onRefused('invalidNumbering');
      }
      setSent(numbering.data.prefix);
      return onSave({ numbering: numbering.data });
    },
    undo: () => setTyped(first),
  });

  return (
    <form onSubmit={submit} noValidate>
      <Stack gap="lg">
        <PageHeader title={head.title} back={head.back} tag={head.tag} />
        <CopyFailed failed={stale} />
        <Stack gap="lg" className={classes.sections}>
          <SettingsSection
            title={title}
            split
            fold={{
              line: made.success ? dayCode(made.data, today, 1) : '',
              opens: refused || taken || outcome !== null,
            }}
          >
            <Stack gap="sm">
              <SaveMessage
                outcome={outcome === 'invalidNumbering' ? null : outcome}
                words={{
                  saved: t('settings.savedMark'),
                  failed: t('setup.saveFailed'),
                  forbidden: t('setup.saveFailed'),
                  refused: t('setup.saveRefused'),
                  conflict: t('setup.conflict'),
                  reload: t('setup.conflictReload'),
                }}
                onReload={onReload}
              />
              <NumberingFields
                refused={refused}
                value={typed}
                onChange={setTyped}
                error={
                  taken && sent === typed.prefix.trim().toUpperCase()
                    ? t('documents.prefixTaken', { other: otherName })
                    : undefined
                }
                example={(numbering) =>
                  t('documents.example', { code: dayCode(numbering, today, 1) })
                }
              />
            </Stack>
          </SettingsSection>
        </Stack>
      </Stack>
    </form>
  );
}
