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
import { useParams } from 'react-router';
import { ActionButton } from '../../components/atoms/ActionButton';
import { PageState } from '../../components/organisms/PageState';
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
import { Loaded } from '../../frame/Loaded';
import { refusal, useLoad, type OperatorPageProps } from '../../page';
import { LandingCard, LandingSection } from '../../parts/SettingsLanding';
import { PageShell } from '../../parts/PageShell';
import { type GroupId, GROUPS, type SettingsGroup } from '../../settingsGroups';

/** What the page shows of one company: the list's line and the three records its cards read, each null where its read failed. */
type Company = {
  client: ClientListItem;
  methods: SignInMethods | null;
  switches: StaffSwitches | null;
  settings: ConfigDoc | null;
  shown: SettingsShown | null;
};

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

/**
 * One company's settings from credo's side, at `/operator/clients/:code`: the company's name and
 * code, one line saying what credo sets and what its root sets, and a card for each of the ten
 * groups credo sets, under five headings, each card saying what is
 * set now and opening its page. A record that does not read leaves its card's line out; the card
 * still opens its page. A code that is not in the list is said so, with the way back.
 */
export function CompanyPage({ api, onSignedOut }: OperatorPageProps) {
  const { t } = useTranslation();
  const { code = '' } = useParams();
  const loaded = useLoad<Company | null>(
    ['company', code],
    async () => {
      const client = (await api.listClients()).find((item) => item.code === code);
      if (!client) return null;
      /** A record that does not read is no line; a 401 still ends the sign-in. */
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
      return { client, methods, switches, settings, shown };
    },
    { onSignedOut },
    { fresh: true },
  );
  const company = loaded.data;
  return (
    <Loaded status={loaded.status} onRetry={loaded.reload}>
      {company ? (
        <PageShell
          title={t('operator.companyTitle', { name: company.client.name, code })}
          subtitle={t('operator.companyIntro')}
          back={{ href: '/operator/clients', children: t('nav.clients') }}
          status="ready"
        >
          <Stack gap="xl">
            {COMPANY_SECTIONS.map(({ section, word }) => (
              <LandingSection key={section} heading={t(word)}>
                {COMPANY_GROUPS.filter((group) => group.section === section).map((group) => (
                  <LandingCard
                    key={group.id}
                    to={companyAddress(code, group.id)}
                    icon={group.icon}
                    name={t(group.name)}
                    purpose={t(group.purpose)}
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
