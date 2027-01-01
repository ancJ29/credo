import type { Language } from '@credo/shared';
import { Box, Group, Stack, Text } from '@mantine/core';
import { IconChevronLeft } from '@tabler/icons-react';
import { Fragment, type ReactNode, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { ActionButton } from '../components/atoms/ActionButton';
import { IconAction } from '../components/atoms/IconAction';
import { NoteMark } from '../components/atoms/NoteMark';
import { PageFoot } from '../components/organisms/PageFoot';
import { PageHeader } from '../components/organisms/PageHeader';
import { ICON_SIZES, TYPE, WEIGHTS } from '../design-system/tokens';
import { weekdayDay } from '../day';
import { firstEntry } from '../historyPlace';
import { stepOf } from './orderFormState';
import classes from './OrderStages.module.css';
import { StartSays } from './UnsavedOrders';
import type { TypedHandle } from './useTypedOrder';

/** One step of a new order's form: whether its boxes are valid, and what it draws. */
export type Stage = { key: string; ready: boolean; body: ReactNode };

/** How long after "Tiếp" the last step's presses take nothing: the second tap of a double tap lands on the save, which
 * stands where "Tiếp" stood. */
const STEP_GUARD_MS = 500;

/** The address's steps of a new order on a phone (`?step=N`, one history entry each). */
export function useStages({
  stages,
  typed,
}: {
  stages: readonly Stage[];
  /** The form's place on the device, named in the address before a step is left. */
  typed: TypedHandle | undefined;
}) {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const step = stepOf(
    Number(params.get('step')),
    stages.map((one) => one.ready),
  );
  /** The steps this visit went forward through, so that "‹" can take the history back one. */
  const forward = useRef(0);
  /** When "Tiếp" was last pressed, by that press's own clock: never for a step reached any other way. */
  const movedAt = useRef(-Infinity);
  const entry = (to: number) => {
    // named in the entry left and in the one pushed, typed or not: an entry without the name starts another visit
    const next = new URLSearchParams(typed?.name() ?? params);
    next.set('step', String(to));
    return next;
  };
  // a step asked for and not reachable yet is named as the step shown, so that nothing moves on by itself once its
  // boxes are filled: the person presses on. An address kept from the preview there was (`preview=1`, a history entry
  // or a reload) is written without it.
  const behind = Number(params.get('step')) > step;
  const stale = params.has('preview');
  useEffect(() => {
    if (!behind && !stale) return;
    const next = new URLSearchParams(params);
    next.set('step', String(step));
    next.delete('preview');
    setParams(next, { replace: true });
  }, [behind, stale, params, step, setParams]);
  return {
    step,
    /** Every press of the foot, ahead of the press's own act: at the last step, one too soon after "Tiếp" goes no
     * further. */
    press: (event: { timeStamp: number; stopPropagation: () => void }) => {
      if (step < stages.length) movedAt.current = event.timeStamp;
      else if (event.timeStamp - movedAt.current < STEP_GUARD_MS) event.stopPropagation();
    },
    forth: () => {
      forward.current += 1;
      setParams(entry(step + 1));
    },
    back: () => {
      if (forward.current > 0) {
        forward.current -= 1;
        void navigate(-1);
      } else setParams(entry(step - 1), { replace: true });
    },
  };
}

/** The title of a new order on a phone, in its place from the first frame: "‹" where there is somewhere to go back
 * to, the step under the title, "Hủy" at the end; `children` stand under them, in the head that stays in view. */
export function StepsHead({
  line,
  onBack,
  cancel,
  children,
}: {
  line?: ReactNode;
  onBack?: () => void;
  cancel?: ReactNode;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <Box className={classes.head}>
      <Group gap={0} wrap="nowrap" align="center">
        {onBack && (
          <div className={classes.back}>
            <IconAction
              label={t('dock.back')}
              icon={<IconChevronLeft size={ICON_SIZES.bar} />}
              onClick={onBack}
            />
          </div>
        )}
        <div className={classes.title}>
          <PageHeader title={t('orders.newTitle')} />
          {line && <Text {...TYPE.caption}>{line}</Text>}
        </div>
        {cancel && <div className={classes.end}>{cancel}</div>}
      </Group>
      {children}
    </Box>
  );
}

/** Whom the order is for and for when, said in the head once step 1 is left. */
export type For = { name: string; deliverOn: string; orderedOn: string; urgent: boolean };

/** A new order on a phone, a step at a time under a head that stays: the step's boxes and, pinned at the foot, the way
 * on where they are valid (`ready`), which at the last step is the save. */
export function OrderStages({
  steps,
  stages,
  who,
  cancel,
  says,
  first,
  start,
  save,
}: {
  steps: ReturnType<typeof useStages>;
  stages: readonly Stage[];
  who: For;
  cancel: ReactNode;
  /** What stands under the head at every step: a refusal of the last save. */
  says: ReactNode;
  /** What stands under the head at step 1 alone. */
  first: ReactNode;
  /** Where the form started: the order copied, and what the lists no longer hold. */
  start: {
    from: { number: string } | undefined;
    left: number;
    photosLeft: boolean;
    customerGone: 'typed' | 'copy' | null;
  };
  /** The last step's presses, the form's own save: the main one, and the draft's beside it where the main one
   * confirms. */
  save: { message?: ReactNode; main: ReactNode; quiet?: ReactNode };
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const navigate = useNavigate();
  const { key } = useLocation();
  /** The key of the entry the form was opened on, for a history that numbers none. */
  const [entered] = useState(key);
  const { step } = steps;
  const stage = stages[step - 1];
  const last = step === stages.length;
  const head = t('orders.stepHead', { n: step, count: stages.length });
  // the copied order's number is one piece: a line never breaks inside it
  const [copiedBefore, copiedAfter] = t('orders.copiedFrom', { number: '|' }).split('|');
  return (
    <Stack gap="md">
      <StepsHead
        line={
          step === 1 && start.from ? (
            <>
              {`${head} · ${copiedBefore}`}
              <span className={classes.number}>{start.from.number}</span>
              {copiedAfter}
            </>
          ) : (
            head
          )
        }
        onBack={() => {
          if (step > 1) steps.back();
          else void (firstEntry(entered) ? navigate('/orders') : navigate(-1));
        }}
        cancel={cancel}
      >
        {step > 1 && (
          <Stack gap={0} mt="xs">
            <Group gap="xs" wrap="nowrap" align="flex-start">
              <div className={classes.title}>
                <Text fw={WEIGHTS.title} lineClamp={2} className={classes.name}>
                  {who.name}
                </Text>
                <Group gap="xs">
                  {who.orderedOn !== '' && (
                    <Text {...TYPE.caption}>
                      {t('orders.orderedDay', { day: weekdayDay(who.orderedOn, language) })}
                    </Text>
                  )}
                  <Text {...TYPE.caption}>
                    {who.deliverOn === ''
                      ? t('orders.noDeliverDay')
                      : t('orders.deliversOn', { day: weekdayDay(who.deliverOn, language) })}
                  </Text>
                  {who.urgent && <NoteMark kind="urgent" />}
                </Group>
              </div>
              <div className={classes.end}>
                <ActionButton meaning="quiet" onClick={steps.back}>
                  {t('person.edit')}
                </ActionButton>
              </div>
            </Group>
          </Stack>
        )}
      </StepsHead>
      <Box className={classes.says}>
        <Stack gap="md">
          {says}
          {step === 1 && first}
          <StartSays
            from={undefined}
            left={last ? start.left : 0}
            photosLeft={last && start.photosLeft}
            customerGone={step === 1 ? start.customerGone : null}
          />
        </Stack>
      </Box>
      <Stack gap="md">
        {/* keyed: a step takes none of another's boxes as its own */}
        <Fragment key={stage.key}>{stage.body}</Fragment>
      </Stack>
      <div onClickCapture={steps.press}>
        {last ? (
          <PageFoot oneRow message={save.message} main={save.main} quiet={save.quiet} />
        ) : (
          <PageFoot
            main={
              <ActionButton meaning="main" wide disabled={!stage.ready} onClick={steps.forth}>
                {t('orders.stepNext')}
              </ActionButton>
            }
          />
        )}
      </div>
    </Stack>
  );
}
