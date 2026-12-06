import type { ClientListItem, ClientSettingsShownReply, SettingsShown } from '@credo/shared';
import { Checkbox, Stack } from '@mantine/core';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import type { Api } from '../../api';
import { ActionButton } from '../../components/atoms/ActionButton';
import { PageState } from '../../components/organisms/PageState';
import { companyAddress, SHOWN_WORDS } from '../../companyGroups';
import { Loaded } from '../../frame/Loaded';
import { useLoad, type OperatorPageProps } from '../../page';
import { TicksPage, useSavedFades } from '../../parts/TicksPage';
import { useSave } from '../../useSave';

type FormProps = {
  api: Api;
  client: ClientListItem;
  /** The groups as first read. */
  first: ClientSettingsShownReply;
  onSignedOut: () => void;
};

function ShownForm({ api, client, first, onSignedOut }: FormProps) {
  const { t } = useTranslation();
  /** The groups as read, as saved, or as a conflict showed them. */
  const [doc, setDoc] = useState(first);
  /** The ticks as changed here and not yet saved. */
  const [draft, setDraft] = useState<SettingsShown | null>(null);
  /** Whether the "Saved" mark is by the title: it fades after a few seconds. */
  const [saved, setSaved] = useState<'saved' | null>(null);
  const { busy, outcome, run, clear } = useSave<ClientSettingsShownReply>({ onSignedOut });
  useSavedFades(saved, setSaved);
  const ticks = draft ?? doc.shown;
  const changed = SHOWN_WORDS.filter(([key]) => ticks[key] !== doc.shown[key]).map(([, word]) =>
    t(word),
  );
  const tick = (key: keyof SettingsShown, ticked: boolean) =>
    setDraft((was) => ({ ...(was ?? doc.shown), [key]: ticked }));

  async function save(event: SubmitEvent) {
    event.preventDefault();
    setSaved(null);
    const done = await run(async () => {
      const result = await api.setSettingsShown(client.code, {
        shown: ticks,
        version: doc.version,
      });
      // A newer save: the ticks as they are now, and what was ticked is not kept.
      if (result.kind === 'conflict') {
        setDoc(result.current);
        setDraft(null);
      }
      return result;
    });
    if (done) {
      setDoc(done.doc);
      setDraft(null);
      setSaved('saved');
    }
  }

  return (
    <TicksPage
      title={t('operator.shownTitle', { name: client.name })}
      intro={`${t('operator.shownIntro', { name: client.name })} ${t('settings.savesWithBar')}`}
      back={{ href: companyAddress(client.code), children: client.name }}
      saved={saved === 'saved'}
      message={
        outcome === null
          ? undefined
          : outcome.kind === 'conflict'
            ? { kind: 'warning', text: t('operator.methodsConflict') }
            : { kind: 'error', text: t('operator.methodsFailed') }
      }
      changed={changed}
      busy={busy}
      onUndo={() => {
        setDraft(null);
        clear();
      }}
      onSubmit={(event) => void save(event)}
    >
      <Stack gap="lg">
        {SHOWN_WORDS.map(([key, label, line]) => (
          <Checkbox
            key={key}
            label={t(label)}
            description={t(line)}
            checked={ticks[key]}
            onChange={(event) => tick(key, event.currentTarget.checked)}
          />
        ))}
      </Stack>
    </TicksPage>
  );
}

/**
 * The groups of its Settings a company is shown, as credo's operator chooses them, at
 * `/operator/clients/:code/settings-shown`: three ticks (Branding, Languages, Staff), each the root's
 * group's name over what it holds, any of them off; saved as the root's settings are, over the tag
 * read: the save bar while a tick differs from what is saved, "Saved" by the title for a few seconds
 * after. A save over a newer one shows the ticks as they are now; a failure keeps what was ticked.
 * Credo sees and sets every group whatever is ticked here.
 */
export function SettingsShownPage({ api, onSignedOut }: OperatorPageProps) {
  const { t } = useTranslation();
  const { code = '' } = useParams();
  const loaded = useLoad(
    ['settings-shown', code],
    async () => {
      const client = (await api.listClients()).find((item) => item.code === code);
      return client ? { client, first: await api.getSettingsShown(code) } : null;
    },
    { onSignedOut },
    { fresh: true },
  );
  return (
    <Loaded status={loaded.status} onRetry={loaded.reload}>
      {loaded.data ? (
        <ShownForm api={api} onSignedOut={onSignedOut} {...loaded.data} />
      ) : (
        <Stack align="flex-start" gap="lg">
          <PageState state="notFound">{t('operator.rootUnknown')}</PageState>
          <ActionButton meaning="other" to="/operator/clients">
            {t('operator.back')}
          </ActionButton>
        </Stack>
      )}
    </Loaded>
  );
}
