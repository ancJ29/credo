import { type ClientSignInMethodsReply, signInMethodsIsValid } from '@credo/shared';
import { Checkbox, Stack } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { SettingsSection } from '../../components/molecules/SettingsSection';
import { companyAddress, METHOD_WORDS } from '../../companyGroups';
import type { ClientFormProps, OperatorPageProps } from '../../page';
import { ClientPage } from '../../parts/ClientPage';
import { TicksPage, useTicks } from '../../parts/TicksPage';

function MethodsForm({ api, client, doc, onSignedOut }: ClientFormProps<ClientSignInMethodsReply>) {
  const { t } = useTranslation();
  const { ticks, tick, page } = useTicks({
    doc,
    ticksOf: (read) => read.methods,
    words: METHOD_WORDS,
    text: { failed: t('operator.methodsFailed'), conflict: t('operator.methodsConflict') },
    save: (methods, version) => api.setClientSignInMethods(client.code, { methods, version }),
    onSignedOut,
  });
  return (
    <TicksPage
      title={t('operator.methodsButton')}
      back={{ href: companyAddress(client.code), children: client.name }}
      {...page}
      problem={signInMethodsIsValid(ticks) ? null : t('operator.methodsNoWayIn')}
    >
      <SettingsSection title={t('operator.methodsSection')} split>
        <Stack gap="lg">
          {METHOD_WORDS.map(([key, label]) => (
            <Checkbox
              key={key}
              label={t(label)}
              checked={ticks[key]}
              onChange={(event) => tick(key, event.currentTarget.checked)}
            />
          ))}
        </Stack>
      </SettingsSection>
    </TicksPage>
  );
}

/**
 * How a company's people may sign in, as credo's operator sets it, at
 * `/operator/clients/:code/sign-in-methods`: four ticks (code + password, email + password, QR,
 * passkey), saved as the root's settings are: the save bar while a tick differs from what is saved,
 * "Saved" by the title for a few seconds after. With none ticked the save is held, the bar saying why.
 * A save over a newer one keeps what was ticked and offers the other's version; a failure keeps it too.
 */
export function SignInMethodsPage({ api, onSignedOut }: OperatorPageProps) {
  return (
    <ClientPage
      api={api}
      onSignedOut={onSignedOut}
      readKey="sign-in-methods"
      read={(code) => api.getClientSignInMethods(code)}
      form={(props) => <MethodsForm {...props} />}
    />
  );
}
