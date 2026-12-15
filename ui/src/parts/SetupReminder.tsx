import { type Employee, type FirstSetupQuiet, maySetUp, type StaffSetup } from '@credo/shared';
import { IconInfoCircle } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { NoteBlock } from '../components/molecules/NoteBlock';
import { ICON_SIZES } from '../design-system/tokens';
import type { PageProps } from '../page';
import { stillToName } from '../staffNames';
import { useFirstSetupHeldIfAny } from '../useFirstSetup';

/**
 * One quiet line above the staff list that leads back to what the owner put off: the first setup, where
 * she is alone with no department and put it off with "Để sau"; or the naming, where somebody besides
 * her, not locked, is not named. Never both (one needs her alone, the other somebody else), and none
 * where the list opened with a message of its own (`hidden`), for a colleague (the app is told of the
 * setup to the owner alone) or for a word she silenced. "Không hiện lại" takes the line away at the
 * press and brings it back if the call fails; the word is kept on the server, so it holds on every
 * device and after a new sign-in.
 */
export function SetupReminder({
  page,
  setup,
  people,
  hidden,
}: {
  page: PageProps;
  setup: StaffSetup;
  people: readonly Employee[];
  hidden: boolean;
}) {
  const { t } = useTranslation();
  const held = useFirstSetupHeldIfAny();
  const view = held?.view;
  if (!held || !view || hidden) return null;
  const silence = (word: FirstSetupQuiet) => {
    held.quieten(word, true);
    page.api.quietFirstSetup(word).catch(() => held.quieten(word, false));
  };
  const icon = <IconInfoCircle size={ICON_SIZES.bar} />;
  const quiet = (word: FirstSetupQuiet) => ({
    label: t('firstSetup.reminderQuiet'),
    onClick: () => silence(word),
  });
  if (
    view.state === 'open' &&
    view.quiet.includes('ask') &&
    !view.quiet.includes('setup') &&
    page.staffSetupShown !== false &&
    maySetUp(setup, people)
  ) {
    return (
      <NoteBlock
        icon={icon}
        act={{ label: t('firstSetup.reminderSetupAct'), to: '/first-setup' }}
        quiet={quiet('setup')}
      >
        {t('firstSetup.reminderSetup')}
      </NoteBlock>
    );
  }
  const count = stillToName(people).length;
  if (count === 0 || view.quiet.includes('names')) return null;
  return (
    <NoteBlock
      icon={icon}
      act={{ label: t('firstSetup.reminderNamesAct'), to: '/staff/names' }}
      quiet={quiet('names')}
    >
      {t(count === 1 ? 'firstSetup.reminderNamesOne' : 'firstSetup.reminderNames', { count })}
    </NoteBlock>
  );
}
