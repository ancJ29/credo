import { type ListSetup, type SaveListSetupRequest } from '@credo/shared';
import { Stack } from '@mantine/core';
import { type ComponentProps, type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormMessage } from '../components/molecules/FormMessage';
import { PageHeader } from '../components/organisms/PageHeader';
import { SaveBar } from '../components/organisms/SaveBar';
import { SaveMessage } from '../components/organisms/SaveMessage';
import { SettingsSection } from '../components/molecules/SettingsSection';
import { sameWhateverTheKeyOrder } from '../rightsParent';
import { CopyFailed } from './CopyAge';
import { OwnFieldsEditor, ownDraftsOf, ownFieldsFrom, ownSaidByBoxes } from './OwnFieldsEditor';
import classes from './settings.module.css';

/** What a save of a list's setup came to, or that the fields typed are not ones the BFF would take. */
export type ListOutcome = 'saved' | 'failed' | 'refused' | 'conflict' | 'invalidFields' | null;

/** The page's own title, line and way back. */
type Head = Pick<ComponentProps<typeof PageHeader>, 'title' | 'back' | 'tag'>;

/**
 * The one settings page of a list's own fields, for the root's app and credo's console alike: the rows of
 * the fields (a name, a kind, a tick "Show in list"), each opened to its code, names and options, and a
 * save bar while something changed. It keeps what was typed until a save is taken: an outcome that is
 * not "saved" leaves the rows as they are. The caller reads the setup, sends the save and says what came
 * of it; the form is drawn anew (a new `key`) over the setup a save or a reload brings.
 */
export function ListSettings({
  head,
  setup,
  stale = false,
  saving,
  outcome,
  onSave,
  onRefused,
  onReload,
  picking,
}: {
  /** The products' list: a field may be picked on orders. */
  picking?: boolean;
  head: Head;
  setup: ListSetup;
  /** The page's last re-read failed: the setup drawn is the one held before it. */
  stale?: boolean;
  saving: boolean;
  outcome: ListOutcome;
  onSave: (setup: SaveListSetupRequest['setup']) => void;
  /** The fields are not ones the BFF would take: nothing is sent. */
  onRefused: (outcome: 'invalidFields') => void;
  onReload: () => void;
}) {
  const { t } = useTranslation();
  const [first] = useState(() => ownDraftsOf(setup.customFields));
  const [own, setOwn] = useState(first);
  const [open, setOpen] = useState<string | null>(null);
  const [counter, setCounter] = useState(3000);
  const nextKey = () => {
    setCounter((n) => n + 1);
    return counter;
  };
  const changed = sameWhateverTheKeyOrder(own, first) ? [] : [t('lists.ownTitle')];
  /** Raised at each refused press, so that the second is answered as the first. */
  const [refusals, setRefusals] = useState(0);
  const refused = outcome === 'invalidFields' ? refusals + 1 : 0;

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    const kept = ownFieldsFrom(own);
    if (!kept.success) {
      setRefusals((times) => times + 1);
      return onRefused('invalidFields');
    }
    onSave({ customFields: kept.data });
  };

  return (
    <form onSubmit={submit} noValidate>
      <Stack gap="lg">
        <PageHeader title={head.title} back={head.back} tag={head.tag} />
        <CopyFailed failed={stale} />
        <SaveMessage
          outcome={outcome === 'invalidFields' ? null : outcome}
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
        {refused > 0 && !ownSaidByBoxes(own) && (
          <FormMessage reveal={refused} kind="error">
            {t('setup.ownInvalid')}
          </FormMessage>
        )}
        <Stack gap="lg" className={classes.sections}>
          <SettingsSection title={t('lists.ownTitle')} id="own" split>
            <OwnFieldsEditor
              fields={own}
              refused={refused}
              onChange={setOwn}
              nextKey={nextKey}
              open={open}
              onOpen={setOpen}
              picking={picking}
            />
          </SettingsSection>
        </Stack>
        {changed.length > 0 && (
          <SaveBar
            fields={changed}
            // one entry for the whole list, not what was changed in it: no number
            count={false}
            problem={null}
            busy={saving}
            onUndo={() => {
              setOwn(first);
              setOpen(null);
            }}
          />
        )}
      </Stack>
    </form>
  );
}
