import type {
  ClientListItem,
  ConfigDoc,
  SettingsShown,
  SignInMethods,
  StaffSwitches,
} from '@credo/shared';
import { Stack } from '@mantine/core';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import type { Api } from '../../api';
import {
  COMPANY_GROUPS,
  COMPANY_SECTIONS,
  type CompanyGroup,
  companyAddress,
  methodsLine,
  shownLine,
  storageLine,
  switchesLine,
} from '../../companyGroups';
import { type ClientFormProps, type OperatorPageProps, refusal } from '../../page';
import { ClientPage } from '../../parts/ClientPage';
import { LandingCard, LandingSection } from '../../parts/SettingsLanding';
import { PageShell } from '../../parts/PageShell';
import { type GroupId, GROUPS, type SettingsGroup } from '../../settingsGroups';

/** The records the company's cards read, each null where its read failed. */
type Records = {
  methods: SignInMethods | null;
  switches: StaffSwitches | null;
  settings: ConfigDoc | null;
  shown: SettingsShown | null;
};

/** What the page shows of one company: the list's line and its records. */
type Company = Records & { client: ClientListItem };

/** A group of the company's settings by its id, never by its place in the list. */
const groupOf = <Id extends GroupId>(id: Id) =>
  GROUPS.find((group) => group.id === id) as Extract<SettingsGroup, { id: Id }>;

/** What a card says is set now, from the records read; none where its record did not read, and for a group with no live line. */
function lineOf(
  { client, methods, switches, settings, shown }: Company,
  group: CompanyGroup,
  t: TFunction,
) {
  switch (group.id) {
    // The root's own landing words them: its brand's name and colour, its languages with the default.
    case 'branding':
      return settings ? groupOf('branding').summary(settings.config, t) : undefined;
    case 'languages':
      return settings ? groupOf('languages').summary(settings.config, t) : undefined;
    case 'settings-shown':
      return shown ? shownLine(shown, t) : undefined;
    case 'sign-in-methods':
      return methods ? methodsLine(methods, t) : undefined;
    case 'staff':
      return switches ? switchesLine(switches, t) : undefined;
    case 'move':
      return storageLine(client, t);
    default:
      return undefined;
  }
}

/** The company's records, each null where it did not read; a 401 still ends the sign-in. */
async function readRecords(api: Api, code: string, onSignedOut: () => void): Promise<Records> {
  const lost = (error: unknown) => {
    refusal(error, { onSignedOut });
    return null;
  };
  const [methods, switches, settings, shown] = await Promise.all([
    api.getClientSignInMethods(code).then((reply) => reply.methods, lost),
    api.getStaffSwitches(code).then((reply) => reply.switches, lost),
    api.getClientSettings(code).catch(lost),
    api.getSettingsShown(code).then((reply) => reply.shown, lost),
  ]);
  return { methods, switches, settings, shown };
}

function CompanyCards({ client, doc }: ClientFormProps<Records>) {
  const { t } = useTranslation();
  const company: Company = { client, ...doc };
  return (
    <PageShell
      title={t('operator.companyTitle', { name: client.name, code: client.code })}
      back={{ href: '/operator/clients', children: t('nav.clients') }}
      status="ready"
    >
      <Stack gap="xl">
        {COMPANY_SECTIONS.map(({ section, word }) => (
          <LandingSection key={section} heading={t(word)}>
            {COMPANY_GROUPS.filter((group) => group.section === section).map((group) => (
              <LandingCard
                key={group.id}
                to={companyAddress(client.code, group.id)}
                icon={group.icon}
                name={t(group.name)}
                purpose={'purpose' in group ? t(group.purpose) : undefined}
                line={lineOf(company, group, t)}
                swatch={
                  group.id === 'branding' && company.settings
                    ? groupOf('branding').swatch(company.settings.config)
                    : undefined
                }
                danger={'danger' in group}
              />
            ))}
          </LandingSection>
        ))}
      </Stack>
    </PageShell>
  );
}

/**
 * One company's settings from credo's side, at `/operator/clients/:code`: the company's name and
 * code and a card for each of the ten groups credo sets, under five headings, each card saying what is
 * set now and opening its page. A record that does not read leaves its card's line out; the card
 * still opens its page. A code that is not in the list is said so, with the way back.
 */
export function CompanyPage({ api, onSignedOut }: OperatorPageProps) {
  return (
    <ClientPage
      api={api}
      onSignedOut={onSignedOut}
      readKey="company"
      read={(code) => readRecords(api, code, onSignedOut)}
      form={(props) => <CompanyCards {...props} />}
    />
  );
}
