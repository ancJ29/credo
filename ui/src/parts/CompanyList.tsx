import type { ClientListItem, ConfigDoc, SettingsShown, SignInMethods } from '@credo/shared';
import { Stack } from '@mantine/core';
import type { TFunction } from 'i18next';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { GroupColumns } from '../components/atoms/GroupColumns';
import { MenuGroup } from '../components/atoms/MenuGroup';
import { MenuRow } from '../components/atoms/MenuRow';
import { Tag } from '../components/atoms/Tag';
import { SectionTitle } from '../components/molecules/SectionTitle';
import {
  companyAddress,
  DELETE_ROW,
  methodsLine,
  OPERATOR_GROUPS,
  OPERATOR_ROWS,
  ROOT_ROW,
  storageLine,
} from '../companyGroups';
import { rootTagged, shownLine } from '../companySections';
import { PHONE_QUERY, WIDTHS } from '../design-system/tokens';
import { isSaved, SECTIONS, type SettingsGroup, GROUPS } from '../settingsGroups';
import { useMatches } from '../useMatches';
import { GroupHeading } from './SettingsLanding';

/** The records the company's rows read, each null where its read failed. */
export type Records = {
  methods: SignInMethods | null;
  settings: ConfigDoc | null;
  shown: SettingsShown | null;
};

/** One block of the page: its head on its own line above its rows; a phone draws one list of groups, no head but where `phoneHead` says (a group label). */
function Block({
  heading,
  phoneHead,
  children,
}: {
  heading: string;
  phoneHead?: boolean;
  children: ReactNode;
}) {
  const phone = useMatches(null, PHONE_QUERY);
  return (
    <Stack component="section" gap="md">
      {phone ? (
        phoneHead && <GroupHeading>{heading}</GroupHeading>
      ) : (
        <SectionTitle label={heading} />
      )}
      <Stack gap="xl">{children}</Stack>
    </Stack>
  );
}

/** A group of rows, under its grey label where it has one, one column at most `WIDTHS.column` wide. */
function Rows({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <Stack gap="xs" maw={WIDTHS.column}>
      {label !== undefined && <GroupHeading order={4}>{label}</GroupHeading>}
      <MenuGroup framed={false}>{children}</MenuGroup>
    </Stack>
  );
}

/** One of the eleven sections as a row: what is set now (the section's own live line, with its swatch), and "Root" where the root may set it while not all eleven are set. */
function SectionRow({
  group,
  code,
  settings,
  shown,
  t,
}: {
  group: SettingsGroup;
  code: string;
  settings: ConfigDoc | null;
  shown: SettingsShown | null;
  t: TFunction;
}) {
  const config = settings?.config;
  const saved = config !== undefined && isSaved(group);
  return (
    <MenuRow
      even
      to={companyAddress(code, group.operator)}
      icon={group.icon}
      line={saved ? group.summary(config, t) : undefined}
      swatch={saved && 'swatch' in group ? group.swatch(config) : undefined}
      tag={shown && rootTagged(shown, group.id) ? <Tag>{t('settings.rootTag')}</Tag> : undefined}
    >
      {t(`settings.group.${group.id}.name`)}
    </MenuRow>
  );
}

/** What an operator's own row says is set now, from the records read; none where its record did not read and for a row with no live line. */
function lineOf(
  id: (typeof OPERATOR_ROWS)[number]['id'],
  client: ClientListItem,
  methods: SignInMethods | null,
  t: TFunction,
) {
  switch (id) {
    case 'sign-in-methods':
      return methods ? methodsLine(methods, t) : undefined;
    case 'move':
      return storageLine(client, t);
    default:
      return undefined;
  }
}

/** A company's settings as one list in three blocks: what its root may set (the count, then the eleven sections in their four groups, "Root" on the ones ticked while not all eleven are, each with what is set now), the operator's own rows (sign-in, the root's password, the settings file, the storage), and the delete, last, in red. A record that is null leaves its rows' lines out; every row still opens its page. */
export function CompanyList({
  client,
  methods,
  settings,
  shown,
}: { client: ClientListItem } & Records) {
  const { t } = useTranslation();
  const { code } = client;
  return (
    <Stack gap="xl">
      <Block heading={t('operator.sectionBrand')}>
        <GroupColumns>
          <Rows>
            <MenuRow
              even
              to={companyAddress(code, ROOT_ROW.id)}
              icon={ROOT_ROW.icon}
              line={shown ? shownLine(shown, t) : undefined}
            >
              {t(ROOT_ROW.name)}
            </MenuRow>
          </Rows>
        </GroupColumns>
        <GroupColumns>
          {SECTIONS.map(({ section, word }) => (
            <Rows key={section} label={t(word)}>
              {GROUPS.filter((group) => group.section === section).map((group) => (
                <SectionRow
                  key={group.id}
                  group={group}
                  code={code}
                  settings={settings}
                  shown={shown}
                  t={t}
                />
              ))}
            </Rows>
          ))}
        </GroupColumns>
      </Block>
      <Block heading={t('operator.sectionOperator')}>
        <GroupColumns>
          {OPERATOR_GROUPS.map(({ group, word }) => (
            <Rows key={group} label={t(word)}>
              {OPERATOR_ROWS.filter((row) => row.group === group).map((row) => (
                <MenuRow
                  key={row.id}
                  even
                  to={companyAddress(code, row.id)}
                  icon={row.icon}
                  line={lineOf(row.id, client, methods, t)}
                >
                  {t(row.name)}
                </MenuRow>
              ))}
            </Rows>
          ))}
        </GroupColumns>
      </Block>
      <Block heading={t('operator.sectionDanger')} phoneHead>
        <GroupColumns>
          <Rows>
            <MenuRow
              even
              danger
              to={companyAddress(code, DELETE_ROW.id)}
              icon={DELETE_ROW.icon}
              line={t(DELETE_ROW.purpose)}
            >
              {t(DELETE_ROW.name)}
            </MenuRow>
          </Rows>
        </GroupColumns>
      </Block>
    </Stack>
  );
}
