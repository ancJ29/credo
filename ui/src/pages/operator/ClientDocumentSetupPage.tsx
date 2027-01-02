import {
  type ClientStaffSetupReply,
  type ConfigDoc,
  type DocumentSetupDoc,
  type DocumentSetupKind,
  PREFIX_TAKEN,
  type SaveDocumentSetupRequest,
  type SaveStaffSetupRequest,
} from '@credo/shared';
import { Stack } from '@mantine/core';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Api } from '../../api';
import { companyAddress } from '../../companyGroups';
import { localToday } from '../../day';
import { Loaded } from '../../frame/Loaded';
import { type ClientFormProps, type OperatorPageProps, useLoad } from '../../page';
import { ClientPage } from '../../parts/ClientPage';
import { DriversForm } from '../../parts/DeliveryDrivers';
import { OneSaveBar } from '../../parts/OneSaveBar';
import { type DocumentOutcome, DocumentSettings } from '../../parts/DocumentSettings';
import {
  DRIVER_RULES,
  ORDER_RULES,
  OrderRulesSettings,
  PLACE_RULES,
  SPEAK_RULES,
} from '../../parts/OrderRulesSettings';
import { OwnFieldsSettings } from '../../parts/OwnFieldsSettings';
import { PhotoYearsSettings } from '../../parts/PhotoYearsSettings';
import { QuantityPicksSettings } from '../../parts/QuantityPicksSettings';
import { ReasonSettings } from '../../parts/ReasonSettings';
import { ShopPlaceSettings } from '../../parts/ShopPlaceSettings';
import { lookUpPlace } from '../../placeWords';
import { SlipSettings } from '../../parts/SlipSettings';
import { SpeakSettings } from '../../parts/SpeakSettings';
import { TrackingSettings } from '../../parts/TrackingSettings';
import { clientCalls } from '../../parts/SavedSettings';
import classes from '../../parts/settings.module.css';
import { SETUP_CALLS } from '../../setupCalls';
import { useSave } from '../../useSave';
import { useRootTag } from './useRootTag';

/** The drivers' departments of a client, saved by the operator through the staff setup in the root's place: the root's own ticks, without the lines that name people (the console reads no person of a company). */
function ClientDrivers({
  api,
  code,
  readSettings,
  onSignedOut,
}: {
  api: Api;
  code: string;
  readSettings: () => Promise<ConfigDoc>;
  onSignedOut: () => void;
}) {
  const loaded = useLoad(['client-drivers', code], () => api.getClientStaffSetup(code), {
    onSignedOut,
  });
  // the shop's place section's own read, under its key: a place just saved there shows here at once
  const settings = useLoad(['client-shop-place', code], readSettings, {
    onSignedOut,
  });
  const write = useSave<ClientStaffSetupReply>({ onSignedOut }, { refusedOn400: true });
  const [saved, setSaved] = useState(false);
  const doc = loaded.data;
  const outcome =
    write.outcome === null
      ? saved
        ? 'saved'
        : null
      : write.outcome.kind === 'forbidden'
        ? 'failed'
        : write.outcome.kind;

  async function save(setup: SaveStaffSetupRequest['setup'], version: string) {
    setSaved(false);
    const result = await write.run(() => api.setClientStaffSetup(code, setup, version));
    if (result) {
      loaded.put(result.doc);
      setSaved(true);
    }
  }

  return (
    <Loaded status={doc ? 'ready' : loaded.status} onRetry={loaded.reload}>
      {doc && (
        <DriversForm
          key={doc.version}
          setup={doc.setup}
          saving={write.busy}
          outcome={outcome}
          arranging={settings.data?.config.shopPlace !== undefined}
          onSave={(setup) => save(setup, doc.version)}
          onReload={() => {
            write.clear();
            setSaved(false);
            loaded.reload();
          }}
        />
      )}
    </Loaded>
  );
}

/** The root's own form of a kind's code format, drawn over a client's: a save goes by the operator's call, in the root's place. */
function ClientDocumentSetupForm({
  kind,
  api,
  client,
  doc,
  put,
  check,
  onSignedOut,
  maps,
}: ClientFormProps<DocumentSetupDoc> & {
  kind: DocumentSetupKind;
  maps: OperatorPageProps['maps'];
}) {
  const { t } = useTranslation();
  /** What the form itself says: saved, or a numbering it would not send. */
  const [said, setSaid] = useState<DocumentOutcome>(null);
  const save = useSave<DocumentSetupDoc>({ onSignedOut });
  const tag = useRootTag(api, client.code, kind, onSignedOut);
  const taken = save.detail === PREFIX_TAKEN;
  const readSettings = () => api.getClientSettings(client.code);
  const queries = useQueryClient();
  const photoPlaceKey = ['client-photo-place', client.code];
  const speakMessageKey = ['client-speak-message', client.code];
  /** What every section saved with the client's settings is wired to. */
  const settings = { read: readSettings, save: clientCalls(api, client.code).save, onSignedOut };

  async function send(setup: SaveDocumentSetupRequest['setup']) {
    setSaid(null);
    const done = await save.run(() =>
      api.setClientDocumentSetup(client.code, kind, setup, doc.version),
    );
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

  const form = (
    <DocumentSettings
      key={doc.version}
      kind={kind}
      head={{
        title: t(`settings.group.${kind}.name`),
        tag,
        back: { href: companyAddress(client.code), children: client.name },
      }}
      setup={doc.setup}
      today={localToday()}
      otherName={t(`settings.group.${kind === 'orders' ? 'deliveries' : 'orders'}.name`)}
      saving={save.busy}
      outcome={
        save.outcome === null
          ? said
          : taken
            ? null
            : save.outcome.kind === 'forbidden'
              ? 'failed'
              : save.outcome.kind
      }
      taken={taken}
      onSave={send}
      onRefused={setSaid}
      onReload={() => void reload()}
    />
  );
  // The reasons are saved with the company's settings and the drivers' departments with the staff setup, records of their own: a form each under the codes'.
  return (
    <OneSaveBar>
      <Stack gap="lg" className={classes.sections}>
        {form}
        <OwnFieldsSettings
          tick={kind === 'orders' ? 'onNote' : 'none'}
          readKey={[`client-${kind}-fields`, client.code]}
          read={() => SETUP_CALLS[kind].getFor(api, client.code)}
          save={(setup, version) => SETUP_CALLS[kind].saveFor(api, client.code, setup, version)}
          onSignedOut={onSignedOut}
        />
        <ReasonSettings
          kind={kind === 'deliveries' ? 'failReasons' : 'cancelReasons'}
          readKey={['client-reasons', client.code]}
          {...settings}
        />
        {kind === 'orders' && (
          <QuantityPicksSettings readKey={['client-picks', client.code]} {...settings} />
        )}
        {kind === 'orders' && (
          <OrderRulesSettings
            {...ORDER_RULES}
            readKey={['client-order-rules', client.code]}
            // the message's microphone is drawn only where orders take a message: its section reads again
            onSaved={() => queries.invalidateQueries({ queryKey: speakMessageKey })}
            {...settings}
          />
        )}
        {kind === 'orders' && (
          <OrderRulesSettings {...SPEAK_RULES} readKey={speakMessageKey} {...settings} />
        )}
        {kind === 'orders' && (
          <TrackingSettings readKey={['client-tracking', client.code]} {...settings} />
        )}
        {kind === 'deliveries' && maps && (
          <ShopPlaceSettings
            maps={maps}
            words={lookUpPlace}
            readKey={['client-shop-place', client.code]}
            // the place from a photo is drawn only beside a saved shop's place: its section reads again
            onSaved={() => queries.invalidateQueries({ queryKey: photoPlaceKey })}
            {...settings}
          />
        )}
        {kind === 'deliveries' && (
          <OrderRulesSettings {...PLACE_RULES} readKey={photoPlaceKey} {...settings} />
        )}
        {kind === 'deliveries' && (
          <SlipSettings readKey={['client-slip', client.code]} {...settings} />
        )}
        {kind === 'deliveries' && (
          <PhotoYearsSettings readKey={['client-photo-years', client.code]} {...settings} />
        )}
        {kind === 'deliveries' && (
          <SpeakSettings readKey={['client-speak', client.code]} {...settings} />
        )}
        {kind === 'deliveries' && (
          <OrderRulesSettings
            {...DRIVER_RULES}
            readKey={['client-change-driver', client.code]}
            {...settings}
          />
        )}
        {kind === 'deliveries' && (
          <ClientDrivers
            api={api}
            code={client.code}
            readSettings={readSettings}
            onSignedOut={onSignedOut}
          />
        )}
      </Stack>
    </OneSaveBar>
  );
}

/**
 * A client's code format of orders or of delivery requests as its root sees it, at
 * `/operator/clients/:code/order-setup` or `delivery-setup`: the root's own form over the client's stored
 * setup, saved by the operator in the root's place without signing in as it, whether or not credo shows the
 * company the section. The delivery requests' page holds the drivers' departments too, ticks alone: the
 * console names no person of a company. A code that is not in the list is said so, with the way back.
 */
export function ClientDocumentSetupPage({
  kind,
  api,
  onSignedOut,
  maps,
}: OperatorPageProps & { kind: DocumentSetupKind }) {
  return (
    <ClientPage
      api={api}
      onSignedOut={onSignedOut}
      readKey={`client-${kind}-setup`}
      read={(code) => api.getClientDocumentSetup(code, kind)}
      form={(props) => <ClientDocumentSetupForm kind={kind} maps={maps} {...props} />}
    />
  );
}
