import { type DocumentSetupKind, PREFIX_TAKEN, type SaveDocumentSetupRequest } from '@credo/shared';
import { Stack } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../components/organisms/PageHeader';
import { Loaded } from '../frame/Loaded';
import { type PageProps, useLoad } from '../page';
import { useSave } from '../useSave';
import { SETUP_CALLS } from '../setupCalls';
import { DeliveryDrivers } from './DeliveryDrivers';
import { OneSaveBar } from './OneSaveBar';
import { OwnFieldsSettings } from './OwnFieldsSettings';
import { DRIVER_RULES, ORDER_RULES, OrderRulesSettings } from './OrderRulesSettings';
import { QuantityPicksSettings } from './QuantityPicksSettings';
import { ReasonSettings } from './ReasonSettings';
import { ShopPlaceSettings } from './ShopPlaceSettings';
import { SlipSettings } from './SlipSettings';
import { SpeakSettings } from './SpeakSettings';
import { companyCalls } from './SavedSettings';
import { type DocumentOutcome, DocumentSettings } from './DocumentSettings';
import { useSectionBack } from './sectionBack';
import classes from './settings.module.css';

/** The root's page for how a kind's code is made, in Settings: it keeps its own record and saves on its own
 * version; an outcome that is not "saved" keeps what was typed. A prefix the other kind has is said at its box. */
function DocumentSetupPage({ kind, ...page }: PageProps & { kind: DocumentSetupKind }) {
  const { api } = page;
  const { t } = useTranslation();
  const loaded = useLoad([`${kind}-setup-doc`], () => api.getDocumentSetup(kind), page);
  const write = useSave<undefined>(page);
  /** What the form itself or a saved write says; a failed one is `write`'s. */
  const [said, setSaid] = useState<DocumentOutcome>(null);
  const taken = write.detail === PREFIX_TAKEN;
  const outcome: DocumentOutcome =
    write.outcome === null
      ? said
      : taken
        ? null
        : write.outcome.kind === 'forbidden'
          ? 'failed'
          : write.outcome.kind;
  const doc = loaded.data;
  const head = { title: t(`settings.group.${kind}.name`), back: useSectionBack() };

  async function save(setup: SaveDocumentSetupRequest['setup'], version: string) {
    setSaid(null);
    const result = await write.run(() => api.saveDocumentSetup(kind, setup, version));
    if (result) {
      loaded.put(result.doc);
      setSaid('saved');
    }
  }

  return (
    <Stack gap="lg">
      {/* The form draws its own head; until the setup reads (or when it fails to), this one keeps the way back. */}
      {!doc && <PageHeader {...head} />}
      <Loaded status={doc ? 'ready' : loaded.status} onRetry={loaded.reload}>
        {doc && (
          <DocumentSettings
            key={doc.version}
            kind={kind}
            head={head}
            setup={doc.setup}
            today={page.today()}
            otherName={t(`settings.group.${kind === 'orders' ? 'deliveries' : 'orders'}.name`)}
            stale={loaded.checkFailed}
            saving={write.busy}
            outcome={outcome}
            taken={taken}
            onSave={(setup) => save(setup, doc.version)}
            onRefused={setSaid}
            onReload={() => {
              write.clear();
              setSaid(null);
              loaded.reload();
            }}
          />
        )}
      </Loaded>
    </Stack>
  );
}

/** The company's list of reasons of the kind, saved with its settings. */
const ownReasons = (kind: 'failReasons' | 'cancelReasons', page: PageProps) => (
  <ReasonSettings
    kind={kind}
    readKey={['config-doc']}
    read={() => page.api.getConfig()}
    save={companyCalls(page.api).save}
    onSaved={page.readSettings}
    onSignedOut={page.onSignedOut}
    onForbidden={page.onForbidden}
  />
);

/** The own fields of a kind of transaction, saved over their own version. */
const ownFields = (kind: DocumentSetupKind, tick: 'onNote' | 'none', page: PageProps) => (
  <OwnFieldsSettings
    tick={tick}
    readKey={[`${kind}-fields-doc`]}
    read={() => SETUP_CALLS[kind].get(page.api)}
    save={(setup, version) => SETUP_CALLS[kind].save(page.api, setup, version)}
    onSignedOut={page.onSignedOut}
    onForbidden={page.onForbidden}
  />
);

/** The root's Settings > Orders: every section under the page's one save bar. */
export const OrderSettings = (page: PageProps) => (
  <OneSaveBar>
    <Stack gap="lg" className={classes.sections}>
      <DocumentSetupPage kind="orders" {...page} />
      {ownFields('orders', 'onNote', page)}
      {ownReasons('cancelReasons', page)}
      <QuantityPicksSettings
        readKey={['picks-doc']}
        read={() => page.api.getConfig()}
        save={companyCalls(page.api).save}
        onSaved={page.readSettings}
        onSignedOut={page.onSignedOut}
        onForbidden={page.onForbidden}
      />
      <OrderRulesSettings
        {...ORDER_RULES}
        readKey={['order-rules-doc']}
        read={() => page.api.getConfig()}
        save={companyCalls(page.api).save}
        onSaved={page.readSettings}
        onSignedOut={page.onSignedOut}
        onForbidden={page.onForbidden}
      />
    </Stack>
  </OneSaveBar>
);
/** The root's Settings > Delivery requests. */
export const DeliverySettings = (page: PageProps) => (
  <OneSaveBar>
    <Stack gap="lg" className={classes.sections}>
      <DocumentSetupPage kind="deliveries" {...page} />
      {ownFields('deliveries', 'none', page)}
      {ownReasons('failReasons', page)}
      {page.maps && (
        <ShopPlaceSettings
          maps={page.maps}
          // a key of its own: a save of another section must not draw this form anew
          readKey={['shop-place-doc']}
          read={() => page.api.getConfig()}
          save={companyCalls(page.api).save}
          onSaved={page.readSettings}
          onSignedOut={page.onSignedOut}
          onForbidden={page.onForbidden}
        />
      )}
      <SlipSettings
        readKey={['slip-doc']}
        read={() => page.api.getConfig()}
        save={companyCalls(page.api).save}
        onSaved={page.readSettings}
        onSignedOut={page.onSignedOut}
        onForbidden={page.onForbidden}
      />
      <SpeakSettings
        readKey={['speak-doc']}
        read={() => page.api.getConfig()}
        save={companyCalls(page.api).save}
        onSaved={page.readSettings}
        onSignedOut={page.onSignedOut}
        onForbidden={page.onForbidden}
      />
      <OrderRulesSettings
        {...DRIVER_RULES}
        readKey={['change-driver-doc']}
        read={() => page.api.getConfig()}
        save={companyCalls(page.api).save}
        onSaved={page.readSettings}
        onSignedOut={page.onSignedOut}
        onForbidden={page.onForbidden}
      />
      {/* The drivers' departments are saved with the staff setup, which is Staff's section: drawn only where it is open too. */}
      {page.staffSetupShown !== false && <DeliveryDrivers {...page} />}
    </Stack>
  </OneSaveBar>
);
