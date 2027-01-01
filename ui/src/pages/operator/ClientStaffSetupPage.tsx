import { type ClientStaffSetupReply, type SaveStaffSetupRequest, UNIT_HELD } from '@credo/shared';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';
import { MenuGroup } from '../../components/atoms/MenuGroup';
import { MenuRow } from '../../components/atoms/MenuRow';
import { SettingsSection } from '../../components/molecules/SettingsSection';
import { companyAddress, STAFF_ROW, switchesLine } from '../../companyGroups';
import { type ClientFormProps, type OperatorPageProps, useLoad } from '../../page';
import { ClientPage } from '../../parts/ClientPage';
import { StaffForm } from '../../parts/StaffSettings';
import { usePhone } from '../../usePhone';
import { useSave } from '../../useSave';
import classes from '../../parts/settings.module.css';
import { useRootTag } from './useRootTag';

/** The root's own form of the staff setup, drawn over a client's: a save goes by the operator's call, in the root's place, with the people in each unit as counts. */
function ClientStaffSetupForm({
  api,
  client,
  doc,
  put,
  check,
  onSignedOut,
}: ClientFormProps<ClientStaffSetupReply>) {
  const { t } = useTranslation();
  /** What the form itself says: saved, or a field or the numbering it would not send. */
  const [said, setSaid] = useState<'saved' | 'invalidFields' | 'invalidNumbering' | null>(null);
  const save = useSave<ClientStaffSetupReply>({ onSignedOut }, { refusedOn400: true });
  const tag = useRootTag(api, client.code, 'staff', onSignedOut);
  // What credo turned on for the company's people, read afresh at each visit: the page of the items saves it.
  const items = useLoad(
    ['client-staff-items', client.code],
    () => api.getStaffSwitches(client.code),
    { onSignedOut },
    { fresh: true },
  );
  const { hash } = useLocation();
  const phone = usePhone();
  // An address ending `#own` brings the custom fields into view once, when the setup is first drawn: not again at a save or a re-read.
  useEffect(() => {
    if (hash === '#own') document.getElementById('own')?.scrollIntoView?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, at the first draw
  }, []);

  async function send(setup: SaveStaffSetupRequest['setup']) {
    setSaid(null);
    const done = await save.run(() => api.setClientStaffSetup(client.code, setup, doc.version));
    if (done) {
      put(done.doc);
      setSaid('saved');
    }
  }

  async function reload() {
    // A read that failed leaves the conflict said, and Reload can be tried again.
    if (await check()) {
      save.clear();
      setSaid(null);
    }
  }

  const failed =
    save.outcome?.kind !== 'refused'
      ? 'failed'
      : save.detail === UNIT_HELD
        ? 'unitHeld'
        : 'refused';
  const itemsRow = (
    <MenuGroup framed={false} last={!phone}>
      <MenuRow
        even
        to={companyAddress(client.code, STAFF_ROW.id)}
        icon={STAFF_ROW.icon}
        line={items.data ? switchesLine(items.data.switches, t) : undefined}
      >
        {t(STAFF_ROW.name)}
      </MenuRow>
    </MenuGroup>
  );
  return (
    <StaffForm
      key={doc.version}
      setup={doc.setup}
      countOf={(kind, id) => doc.people[kind][id] ?? 0}
      head={{
        title: t('settings.group.staff.name'),
        tag,
        back: { href: companyAddress(client.code), children: client.name },
      }}
      credoLine={false}
      stepsSet={doc.stepsSet}
      lead={
        // On a phone the row stands alone among the folds, with their one line under it: its name says it all.
        phone ? (
          <div className={classes.rowAlone} data-fold="true">
            {itemsRow}
          </div>
        ) : (
          <SettingsSection title={t('setup.extraTitle')} split>
            {itemsRow}
          </SettingsSection>
        )
      }
      saving={save.busy}
      outcome={save.outcome ? (save.outcome.kind === 'conflict' ? 'conflict' : failed) : said}
      onSave={(setup) => void send(setup)}
      onRefused={setSaid}
      onReload={() => void reload()}
    />
  );
}

/**
 * A client's departments and positions, own fields and numbering as its root sees them, at
 * `/operator/clients/:code/staff-setup`: the root's own form over the client's stored setup, with
 * the people in each unit counted, saved by the operator in the root's place without signing in as
 * it. A code that is not in the list is said so, with the way back.
 */
export function ClientStaffSetupPage({ api, onSignedOut }: OperatorPageProps) {
  return (
    <ClientPage
      api={api}
      onSignedOut={onSignedOut}
      readKey="client-staff-setup"
      read={(code) => api.getClientStaffSetup(code)}
      form={(props) => <ClientStaffSetupForm {...props} />}
    />
  );
}
