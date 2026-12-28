import { type Employee, type Language, limitsPresses, type StaffSetup } from '@credo/shared';
import { Anchor, Stack, Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useCopy } from '../copies';
import { useFlow, useGiveAct, useStateWord } from '../flow';
import { type PageProps, useLoad } from '../page';
import { settingsAddress } from '../settingsAddress';
import { stepsOfPerson } from '../whoPresses';

/** A person's steps once the company limits any: read on the root's own route, which alone says who is left out. */
function Named({ page, person, setup }: { page: PageProps; person: Employee; setup: StaffSetup }) {
  const { t, i18n } = useTranslation();
  const stateWord = useStateWord();
  const flow = useFlow(page);
  const giveAct = useGiveAct(page);
  // refused while credo shows the company no statuses: the tab then says nothing of the steps
  const { data } = useLoad(['flow-presses'], () => page.api.getPresses(), {
    ...page,
    onForbidden: undefined,
  });
  if (!data) return null;
  const steps = stepsOfPerson(flow, data.presses, person, setup, {
    t,
    language: i18n.language as Language,
    stateWord,
    giveAct,
  });
  return (
    <Stack gap={0} align="flex-start" mb="md">
      <Text>{t('flow.who.steps', { steps: steps.join(', ') || '—' })}</Text>
      <Anchor component={Link} to={settingsAddress('flow')} size="sm">
        {t('flow.who.setAt')}
      </Anchor>
    </Stack>
  );
}

/** On a person's rights tab, where the company limits who presses any step: the steps whose lists name them,
 * read only, with the way to where they are set. Nothing where no step is limited. */
export function PersonSteps(props: { page: PageProps; person: Employee; setup: StaffSetup }) {
  const limited = limitsPresses(useCopy('list-fields', props.page).data?.presses);
  return limited ? <Named {...props} /> : null;
}
